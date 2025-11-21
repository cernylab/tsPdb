import { Pdb } from './pdb';
import { parseFloatSkipLeadingWhitespace as msParseFloat, parseIntSkipLeadingWhitespace as msParseInt } from './parse-numbers';

type LineKind = 'atom'|'author'|'end-of-model'|'expdta'|'header'|'obsoleted-by'|'remark'|'split'|'supersedes'|'title';
const LineKinds: [string, LineKind|'unknown'][] = [
    ['ATOM', 'atom'],
    ['AUTHOR', 'author'],
    ['ENDMDL', 'end-of-model'],
    ['EXPDTA', 'expdta'],
    ['HEADER', 'header'],
    ['HETATM', 'atom'],
    ['OBSLTE', 'obsoleted-by'],
    ['REMARK', 'remark'],
    ['SPLIT', 'split'],
    ['SPRSDE', 'supersedes'],
    ['TITLE', 'title']
];

const Months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

const LineHandlers: Record<LineKind, typeof authorLine> = {
    atom: atomLine,
    author: authorLine,
    'end-of-model': (_text: string, stru: Pdb.Structure) => { stru.numberOfModels++; },
    expdta: expdtaLine,
    header: headerLine,
    'obsoleted-by': obsoletedByLine,
    remark: remarksLine,
    split: splitLine,
    supersedes: supersedesLine,
    title: titleLine
};

const NLCharCode = 10;
const SpaceCharCode = 32;
const ZeroCharCode = 48;
const NineCharCode = 57;
const DotCharCode = 46;
const PlusCharCode = 43;
const MinusCharCode = 45;

function PdbError(message: string, severity: PdbParser.ErrorSeverity): { kind: 'pdb-error', message: string, severity: PdbParser.ErrorSeverity } {
    return { kind: 'pdb-error', message, severity };
}
function isPdbError(v: unknown): v is { kind: 'pdb-error', message: string, severity: PdbParser.ErrorSeverity } {
    if (typeof v !== 'object')
        return false;
    const o = v as Record<string, string>;
    return o['kind'] === 'pdb-error' && o['message'] !== undefined && o['severity'] !== undefined;
}

function isPdbFloat(str: string, start: number, end: number) {
    let idx = start;

    while (idx < end) {
        if (str.charCodeAt(idx) !== SpaceCharCode)
            break;
        idx++;
    }
    if (idx === end)
        return false;

    const cc = str.charCodeAt(idx);
    if (cc === PlusCharCode || cc === MinusCharCode) {
        if (idx === end - 1)
            return false;
        idx++;
    }

    let haveDot = false;
    while (idx < end) {
        const cc = str.charCodeAt(idx++);
        if (cc >= ZeroCharCode && cc <= NineCharCode)
            continue;
        else if (cc === DotCharCode) {
            if (haveDot)
                return false;
            else {
                haveDot = true;
                continue;
            }
        }

        return false;
    }

    return true;
}

function isPdbInt(str: string, start: number, end: number) {
    let idx = start;

    while (idx < end) {
        if (str.charCodeAt(idx) !== SpaceCharCode && str.charCodeAt(idx) !== MinusCharCode)
            break;
        idx++;
    }

    if (idx === end)
        return false;

    while (idx < end) {
        const cc = str.charCodeAt(idx++);
        if (cc < ZeroCharCode || cc > NineCharCode)
            return false;
    }

    return true;
}

function Stream(data: string) {
    return {
        _data: data,

        position: 0,
        length: data.length,
        lineNo: 0,

        eatLine: function() {
            let end = this.position
            for (; end < this.length; end++) {
                const cc = this._data.charCodeAt(end);
                if (cc == NLCharCode)
                    break;
            }

            const line = this._data.substring(this.position, end);
            this.position = end < this.length ? end + 1 : this.length;

            this.lineNo++;
            return line;
        },
        exhausted: function() { return this.position === this._data.length; }
    };
}

function Structure(): Pdb.Structure {
    return {
        atoms: [],
        header: { classification: '', date: Pdb.Date(0, 0, 0), pdbId: '' },
        titles: [],
        authors: [],
        splitInto: [],
        obsoletes: [],
        remarks: new Map(),
        supersedes: [],
        numberOfModels: 1,
        experimentalMethod: null,
    };
}

function extractFloat(str: string, start: number, end: number) {
    if (!isPdbFloat(str, start, end))
        return NaN;
    return msParseFloat(str, start, end);
}

function extractInt(str: string, start: number, end: number) {
    if (!isPdbInt(str, start, end))
        return NaN;
    return msParseInt(str, start, end);
}

function continuationToIdx(cont: string) {
    const value = extractInt(cont, 0, cont.length);
    if (isNaN(value))
        return 0;
    if (value < 1)
        throw PdbError('Invalid continuation value', 'warning');

    return value -1;
}

function blockedEntry(text: string, blockLength: number, from: number, to: number) {
    const blocks = [];
    for (let idx = from; idx < to && idx < text.length; idx += blockLength + 1)
        blocks.push(text.substring(idx, blockLength));

    return blocks;
}

function extendArray<T>(a: Array<T>, newLength: number, maker: () => T) {
    while (a.length < newLength)
        a.push(maker());

    return a;
}

function pdbDate(str: string) {
    const elems = str.toUpperCase().split('-');
    if (elems.length !== 3)
        throw PdbError('Invalid PDB date string', 'warning');

    const date = extractInt(elems[0], 0, elems[0].length);
    if (isNaN(date) || date < 1 || date > 31)
        throw PdbError('Invalid day in PDB date', 'warning');

    const monthIdx = Months.indexOf(elems[1]);
    if (isNaN(monthIdx) || monthIdx < 0)
        throw PdbError('Invalid month in PDB date', 'warning');

    let year = extractInt(elems[2], 0, elems[2].length);
    if (isNaN(year))
        throw PdbError('Invalid month in PDB date', 'warning');

    year = year < 60 ? year + 2000 : year + 1900;

    return Pdb.Date(year, monthIdx + 1, date);
}

function atomKind(str: string): Pdb.AtomKind {
    if (str === 'ATOM')
        return 'ATOM';
    else if (str === 'HETATM')
        return 'HETATM';

    throw PdbError('Invalid atom kind', 'critical');
}

function atomLine(text: string, stru: Pdb.Structure) {
    const kind = atomKind(text.substring(0, 6).trim());

    const id = extractInt(text, 6, 11);
    const name = text.substring(12, 16).trim();
    const altPos = text.substring(16, 17).trim();
    const residue = text.substring(17, 20).trim();
    const chain = text.substring(21, 22);
    const resNo = extractInt(text, 22, 26);
    const insCode = text.substring(26, 27).trim();
    const x = extractFloat(text, 30, 38);
    const y = extractFloat(text, 38, 46);
    const z = extractFloat(text, 46, 54);
    const occupancy = extractFloat(text, 54, 60);

    let tempFactor;
    if (text.length >= 66)
        tempFactor = extractFloat(text, 60, 66);

    let element;
    if (text.length >= 78)
        element = text.substring(76, 78).trim();

    let charge;
    if (text.length === 80)
        charge = text.substring(78, 80).trim();

    if (isNaN(id))
        throw PdbError('Invalid atom serial', 'critical');
    if (name.length === 0)
        throw PdbError('Empty atom name', 'critical');
    if (isNaN(resNo))
        throw PdbError('Invalid residue number', 'critical');
    if (residue.length === 0)
        throw PdbError('Empty residue component name', 'critical');
    if (isNaN(x))
        throw PdbError('Invalid atom x coordinate', 'critical');
    if (isNaN(y))
        throw PdbError('Invalid atom y coordinate', 'critical');
    if (isNaN(z))
        throw PdbError('Invalid atom z coordinate', 'critical');
    if (isNaN(occupancy))
        throw PdbError('Invalid occupancy value', 'critical');

    stru.atoms.push({
        kind,
        id,
        name,
        residue,
        chain,
        resNo,
        insCode,
        altPos,
        x, y, z,
        occupancy,
        tempFactor: tempFactor && !isNaN(tempFactor) ? tempFactor : void 0,
        element: element && element.length > 0 ? element : void 0,
        charge: charge && charge.length > 0 ? charge : void 0,
        modelNum: stru.numberOfModels,
    });
}

function authorLine(text: string, stru: Pdb.Structure) {
    const content = text.substring(10, 79).trim();
    stru.authors.push(...content.split(',').filter(x => x.length > 0));
}

function expdtaLine(text: string, stru: Pdb.Structure) {
    // EXPDTA format: columns 11-79 contain the experimental method
    // May have continuation lines but we only take the first method
    if (stru.experimentalMethod === null) {
        const content = text.substring(10, 79).trim();
        // Take the first method (before any semicolon if multiple methods)
        const method = content.split(';')[0].trim();
        if (method.length > 0) {
            stru.experimentalMethod = method;
        }
    }
}

function headerLine(text: string, stru: Pdb.Structure) {
    const classification = text.substring(10, 50).trimEnd();
    const date = text.substring(50, 59);
    const idCode = text.substring(62, 66);

    stru.header = {
        classification,
        date: pdbDate(date),
        pdbId: idCode,
    };
}

function obsoletedByLine(text: string, stru: Pdb.Structure) {
    const cont = text.substring(8, 9);
    const contIdx = continuationToIdx(cont);

    stru.obsoletes = extendArray(stru.obsoletes, contIdx + 1, () => ({ date: Pdb.Date(0, 0, 0) , obsoletedId: '', obsoletingIds: [] }));

    const date = pdbDate(text.substring(11, 20));
    const id = text.substring(21, 25);
    const obsoletingIds = blockedEntry(text, 4, 31, 72);

    if (id === '') {
        if (stru.obsoletes[contIdx].obsoletedId === '')
            throw PdbError('No obsoleted PDB ID', 'warning');
    } else {
        stru.obsoletes[contIdx].obsoletedId = id;
        stru.obsoletes[contIdx].date = date;
    }

    stru.obsoletes[contIdx].obsoletingIds.push(...obsoletingIds);
}

function remarksLine(text: string, stru: Pdb.Structure) {
    const num = extractInt(text, 7, 10);
    if (isNaN(num))
        throw PdbError('Invalid remark number', 'critical');

    const v = text.substring(11, 79).trimEnd() + '\n';
    let rmk = stru.remarks.get(num) ?? '';
    rmk += rmk !== '' ? ' ' + v : v;

    stru.remarks.set(num, rmk);
}

function splitLine(text: string, stru: Pdb.Structure) {
    stru.splitInto.push(...blockedEntry(text, 4, 11, 80));
}

function supersedesLine(text: string, stru: Pdb.Structure) {
    const cont = text.substring(8, 9);
    const contIdx = continuationToIdx(cont);

    stru.supersedes = extendArray(stru.supersedes, contIdx + 1, () => ({ supersedingId: '', supersededIds: [] }));

    const id = text.substring(21, 25).toUpperCase();
    const supersededIds = blockedEntry(text, 4, 31, 72);

    if (id === '') {
        if (stru.supersedes[contIdx].supersedingId === '')
            throw PdbError('No superseding PDB ID', 'warning');
    } else
        stru.supersedes[contIdx].supersedingId = id;

    stru.supersedes[contIdx].supersededIds.push(...supersededIds);
}

function titleLine(text: string, stru: Pdb.Structure) {
    const cont = text.substring(8, 9);
    const contIdx = continuationToIdx(cont);

    stru.titles = extendArray(stru.titles, contIdx + 1, () => '');
    if (stru.titles[contIdx].length > 0)
        stru.titles[contIdx] += ' ';

    stru.titles[contIdx] += text.substring(10, 80).trim();
}

function lineKind(line: string) {
    const tag = line.substring(0, 6).trimEnd().toUpperCase();
    const kind = LineKinds.find(([v, _t]) => tag === v);
    return kind ? kind[1] : 'unknown';
}

function processLine(line: string, stru: Pdb.Structure) {
    const kind = lineKind(line);

    if (kind === 'unknown')
        throw PdbError('Unknown line type', 'warning')

    LineHandlers[kind](line, stru);
}

export namespace PdbParser {
    export type ErrorSeverity = 'none'|'warning'|'critical';
    export function compareErrorSeverity(a: ErrorSeverity, b: ErrorSeverity): number {
        if (a === 'none')
            return (b === 'warning' || b === 'critical') ? -1 : 0;
        else if (a === 'warning')
            return b === 'critical'
                ? -1
                : b === 'warning'
                    ? 0
                    : 1;
        else if (a === 'critical')
            return (b === 'none' || b === 'warning') ? 1 : 0;
        return 0;
    }

    export function parse(data: string): { stru: Pdb.Structure, issues: { lineNo: number, severity: ErrorSeverity, message: string }[] } {
        const stru = Structure();
        const stream = Stream(data);
        const issues = [];

        while (!stream.exhausted()) {
            const line = stream.eatLine();

            try {
                processLine(line, stru);
            } catch (e) {
                if (isPdbError(e))
                    issues.push({ lineNo: stream.lineNo, severity: e.severity, message: e.message });
                else
                    throw e;
            }
        }

        return { stru, issues };
    }
}
