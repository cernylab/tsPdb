import Pdb from './pdb';

type LineKind = 'atom'|'author'|'end-of-model'|'header'|'obsoleted-by'|'remark'|'split'|'supersedes'|'title';
const LineKinds: [string, LineKind|'unknown'][] = [
    ['ATOM', 'atom'],
    ['AUTHOR', 'author'],
    ['ENDMDL', 'end-of-model'],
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
    header: headerLine,
    'obsoleted-by': obsoletedByLine,
    remark: remarksLine,
    split: splitLine,
    supersedes: supersedesLine,
    title: titleLine
};

const NLCharCode = 10;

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
    };
}

function continuationToIdx(cont: string) {
    const value = parseInt(cont);
    if (isNaN(value))
        return 0;
    if (value < 1)
        throw new Error('Invalid continuation value');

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
        throw new Error('Invalid PDB date string');

    const date = parseInt(elems[0]);
    if (date < 1 || date > 31)
        throw new Error('Invalid day in PDB date');

    const monthIdx = Months.indexOf(elems[1]);
    if (monthIdx < 0)
        throw new Error('Invalid month in PDB date');

    let year = parseInt(elems[2]);
    year = year < 60 ? year + 2000 : year + 1900;

    return Pdb.Date(year, monthIdx + 1, date);
}

function atomKind(str: string): Pdb.AtomKind {
    if (str === 'ATOM')
        return 'ATOM';
    else if (str === 'HETATM')
        return 'HETATM';

    throw new Error('Invalid atom kind');
}

function atomLine(text: string, stru: Pdb.Structure) {
    const kind = atomKind(text.substring(0, 6).trim());

    const id = parseInt(text.substring(6, 11));
    const name = text.substring(12, 16).trim();
    const altPos = text.substring(16, 17).trim();
    const residue = text.substring(17, 20).trim();
    const chain = text.substring(21, 22);
    const resNo = parseInt(text.substring(22, 26));
    const insCode = text.substring(26, 27).trim();
    const x = parseFloat(text.substring(30, 38));
    const y = parseFloat(text.substring(38, 46));
    const z = parseFloat(text.substring(46, 54));
    const occupancy = parseFloat(text.substring(54, 60));

    let tempFactor;
    if (text.length >= 66)
        tempFactor = parseFloat(text.substring(60, 66));

    let element;
    if (text.length >= 78)
        element = text.substring(76, 78).trim();

    let charge;
    if (text.length === 80)
        charge = text.substring(78, 80).trim();

    if (isNaN(id))
        throw new Error('Invalid atom serial');
    if (isNaN(resNo))
        throw new Error('Invalid residue number');
    if (isNaN(x))
        throw new Error('Invalid atom x coordinate');
    if (isNaN(y))
        throw new Error('Invalid atom y coordinate');
    if (isNaN(z))
        throw new Error('Invalid atom z coordinate');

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
            throw new Error('No obsoleted PDB ID');
    } else {
        stru.obsoletes[contIdx].obsoletedId = id;
        stru.obsoletes[contIdx].date = date;
    }

    stru.obsoletes[contIdx].obsoletingIds.push(...obsoletingIds);
}

function remarksLine(text: string, stru: Pdb.Structure) {
    const num = parseInt(text.substring(7, 10));
    if (isNaN(num))
        throw new Error('Invalid remark number');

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
            throw new Error('No superseding PDB ID');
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
        throw new Error('Unknown line type')

    LineHandlers[kind](line, stru);
}

namespace PdbParser {
    export function parse(data: string): { stru: Pdb.Structure, warnings: string[] } {
        const stru = Structure();
        const stream = Stream(data);
        const warnings = [];

        while (!stream.exhausted()) {
            const line = stream.eatLine();

            try {
                processLine(line, stru);
            } catch (e) {
                warnings.push(`Line ${stream.lineNo}: ${(e as Error).message}`);
            }
        }

        return { stru, warnings };
    }
}

export default PdbParser;
