"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MmCifConverter = void 0;
const components_types_1 = require("./components-types");
const util_1 = require("./util");
const CifEmptySymbol = '.';
const CifUnknownSymbol = '?';
const SingleQuote = "'";
const DoubleQuote = '"';
function CifValue(data) {
    return {
        data,
        state: 'set',
        toString: function () {
            return cifValueToString(this);
        },
    };
}
function NullCifValue(state) {
    return {
        data: '',
        state,
        toString: function () {
            return cifValueToString(this);
        },
    };
}
function KeyValue(key, value) {
    return { key, value };
}
function Loop(keys) {
    const obj = {};
    keys.forEach(k => obj[k] = new Array());
    return obj;
}
function addRow(loop, row) {
    for (const k in row)
        loop[k].push(row[k]);
}
function rowCount(loop) {
    for (const k in loop)
        return loop[k].length;
    return 0;
}
function chainNoToLetters(no) {
    const ltrs = [];
    while (no > 25) {
        const l = no % 26;
        ltrs.push(String.fromCharCode(l + 65));
        no = Math.floor(no / 26) - 1;
    }
    ltrs.push(String.fromCharCode(no + 65));
    return ltrs.reverse().join('');
}
function cifValueToString(value) {
    if (value.state === 'empty')
        return CifEmptySymbol;
    else if (value.state === 'unknown')
        return CifUnknownSymbol;
    else {
        const data = value.data;
        if (typeof data === 'number')
            return data.toString();
        else {
            // Return as multline value
            if ((0, util_1.hasNewline)(data))
                return '\n;' + data + '\n;';
            const encl = encloseIn(data);
            switch (encl) {
                case 'nothing':
                    return data;
                case 'multiline':
                    return '\n;' + data + '\n;\n'; // Value uses both quote chars, write it as multiline value
                default:
                    return encl + data + encl;
            }
        }
    }
}
function encloseIn(s) {
    const hasSingleQuote = s.includes(SingleQuote);
    const hasDoubleQuote = s.includes(DoubleQuote);
    if (!hasSingleQuote && !hasDoubleQuote && !(0, util_1.hasWhitespace)(s)) {
        return (s.length === 0 || s === CifEmptySymbol || s === CifUnknownSymbol)
            ? SingleQuote
            : 'nothing';
    }
    else {
        if (hasSingleQuote && hasDoubleQuote)
            return 'multiline';
        if (hasSingleQuote)
            return isEnclosedIn(s, SingleQuote) ? 'nothing' : DoubleQuote;
        if (hasDoubleQuote)
            return isEnclosedIn(s, DoubleQuote) ? 'nothing' : SingleQuote;
        return SingleQuote;
    }
}
function getComponentType(comp) {
    var _a;
    return (_a = components_types_1.ComponentTypes[comp.toUpperCase()]) !== null && _a !== void 0 ? _a : components_types_1.ComponentTypeIDs.Unknown;
}
function isEnclosedIn(s, enclosure) {
    const minLen = enclosure.length * 2;
    return s.startsWith(enclosure) && s.endsWith(enclosure) && s.length >= minLen;
}
function mkName(category, tag) {
    return `_${category}.${tag}`;
}
function openDataFrame(cif, name) {
    cif += `data_${name}`;
    cif += '\n#\n';
    return cif;
}
function pdbDateToCifDate(d) {
    // Check if date is invalid (default 0,0,0 when no HEADER record in PDB)
    if (d.year === 0 && d.month === 0 && d.date === 0)
        return NullCifValue('unknown');
    return CifValue(`${d.year}-${d.month.toString().padStart(2, '0')}-${d.date.toString().padStart(2, '0')}`);
}
function pdbIdOrDefault(pdbId) {
    // Use 'custom' if PDB ID is empty (no HEADER record in PDB file)
    return pdbId.length > 0 ? pdbId : 'custom';
}
function extractResolutionFromRemark2(remarks) {
    const remark2 = remarks.get(2);
    if (!remark2)
        return null;
    // REMARK 2 format: "RESOLUTION.    X.XX ANGSTROMS."
    const match = remark2.match(/RESOLUTION\.\s+(\d+\.?\d*)\s+ANGSTROM/i);
    if (match && match[1]) {
        const resolution = parseFloat(match[1]);
        if (!isNaN(resolution))
            return resolution;
    }
    return null;
}
function writeRefine(cif, entryId, resolution) {
    return writeKeyValues(cif, 'refine', [
        KeyValue('entry_id', CifValue(entryId)),
        KeyValue('ls_d_res_high', CifValue(resolution.toFixed(2))),
        KeyValue('pdbx_refine_id', NullCifValue('unknown')),
    ]);
}
function writeExptl(cif, entryId, method) {
    return writeKeyValues(cif, 'exptl', [
        KeyValue('entry_id', CifValue(entryId)),
        KeyValue('method', method !== null ? CifValue(method) : NullCifValue('unknown')),
    ]);
}
function writeAtomTypes(cif, atoms) {
    const symbols = new Array();
    atoms.forEach(x => {
        if (x.element && !symbols.includes(x.element))
            symbols.push(x.element);
    });
    const loop = Loop(['symbol']);
    symbols.forEach(x => addRow(loop, { 'symbol': CifValue(x) }));
    return writeLoop(cif, 'atom_type', loop);
}
function writeAtoms(cif, atoms) {
    const loop = Loop([
        'group_PDB', 'id', 'type_symbol', 'label_atom_id', 'label_alt_id', 'label_comp_id', 'label_asym_id', 'label_entity_id', 'label_seq_id', 'pdbx_PDB_ins_code',
        'Cartn_x', 'Cartn_y', 'Cartn_z',
        'occupancy', 'B_iso_or_equiv', 'pdbx_formal_charge',
        'auth_seq_id', 'auth_comp_id', 'auth_asym_id', 'auth_atom_id',
        'pdbx_PDB_model_num'
    ]);
    let labelChainNo = 0;
    let labelChainLetter = '';
    let lastChainId = '';
    let labelSeqId = 0;
    let lastSeqId = NaN;
    let lastComponentType = components_types_1.ComponentTypeIDs.Unknown;
    let lastComponent = '';
    let entityId = 0;
    let lastModelNum = 1;
    for (let idx = 0; idx < atoms.length; idx++) {
        const atom = atoms[idx];
        const id = idx + 1;
        if (atom.modelNum !== lastModelNum) {
            // New model, reset everything
            labelChainNo = 0;
            lastChainId = '';
            lastSeqId = NaN;
            lastComponentType = components_types_1.ComponentTypeIDs.Unknown;
            lastComponent = '';
            entityId = 0;
            lastModelNum = atom.modelNum;
        }
        // More-or-less guessed logic of entity_id generation. May not match the "standard" rules exactly because
        // it is not known what the rules are.
        const cpType = getComponentType(atom.residue);
        if (cpType !== lastComponentType ||
            components_types_1.ComponentTypeIDs.Unknown == cpType ||
            ([components_types_1.ComponentTypeIDs.NonPolymer, components_types_1.ComponentTypeIDs.Ion].includes(cpType) && lastComponent !== atom.residue)) {
            lastComponentType = cpType;
            entityId++;
        }
        lastComponent = atom.residue;
        if (atom.chain !== lastChainId || cpType === components_types_1.ComponentTypeIDs.Ion) {
            labelChainLetter = chainNoToLetters(labelChainNo++);
            lastChainId = atom.chain;
            lastSeqId = atom.resNo;
            labelSeqId = 1;
        }
        if (atom.resNo !== lastSeqId) {
            lastSeqId = atom.resNo;
            labelSeqId++;
        }
        const row = {
            group_PDB: CifValue(atom.kind),
            id: CifValue(id),
            type_symbol: atom.element ? CifValue(atom.element) : NullCifValue('empty'),
            label_atom_id: CifValue(atom.name),
            label_alt_id: atom.altPos ? CifValue(atom.altPos) : NullCifValue('empty'),
            label_comp_id: CifValue(atom.residue),
            label_asym_id: CifValue(labelChainLetter),
            label_entity_id: CifValue(entityId),
            label_seq_id: CifValue(labelSeqId),
            pdbx_PDB_ins_code: atom.insCode ? CifValue(atom.insCode) : NullCifValue('unknown'),
            Cartn_x: CifValue(atom.x.toFixed(3)),
            Cartn_y: CifValue(atom.y.toFixed(3)),
            Cartn_z: CifValue(atom.z.toFixed(3)),
            occupancy: CifValue(atom.occupancy.toFixed(2)),
            B_iso_or_equiv: atom.tempFactor ? CifValue(atom.tempFactor.toFixed(2)) : NullCifValue('unknown'),
            pdbx_formal_charge: atom.charge ? CifValue(atom.charge) : NullCifValue('unknown'),
            auth_atom_id: CifValue(atom.name),
            auth_seq_id: CifValue(atom.resNo),
            auth_comp_id: CifValue(atom.residue),
            auth_asym_id: CifValue(atom.chain),
            pdbx_PDB_model_num: CifValue(atom.modelNum),
        };
        addRow(loop, row);
    }
    return writeLoop(cif, 'atom_site', loop);
}
function writeAuthors(cif, authors) {
    const loop = Loop(['citation_id', 'name', 'ordinal']);
    // If no authors provided, add a placeholder author in valid mmCIF format (Surname, Initials)
    const authorList = authors.length > 0 ? authors : ['Unknown, A.'];
    authorList.forEach((v, idx) => {
        let name;
        const toks = v.split('.');
        // This is a massive guesswork to make mmCif-ish author names
        if (toks[0].length === 1 && toks[toks.length - 1].length > 1) {
            // Last is the family name, the rest are initials
            name = (0, util_1.capitalize)(toks[toks.length - 1]) + ', ' + toks.slice(0, toks.length - 1).join('.') + '.';
        }
        else if (toks[0].length > 1 && toks[toks.length - 1].length === 1) {
            // First token in family name, the rest are initials
            name = (0, util_1.capitalize)(toks[0]) + ', ' + toks.slice(1, toks.length).join('.') + '.';
        }
        else {
            // Cannot decide, use the original form
            name = v;
        }
        loop.citation_id.push(CifValue('primary'));
        loop.name.push(CifValue(name));
        loop.ordinal.push(CifValue(idx + 1));
    });
    return writeLoop(cif, 'citation_author', loop);
}
function writeDictionaryInfo(cif) {
    return writeKeyValues(cif, 'audit_conform', [
        KeyValue('dict_name', CifValue('mmcif_pdbx.dic')),
        KeyValue('dict_version', CifValue('5.279')),
        KeyValue('dict_location', CifValue('http://mmcif.pdb.org/dictionaries/ascii/mmcif_pdbx.dic'))
    ]);
}
function writeKeyValues(cif, category, kvs) {
    const _kvs = Array.isArray(kvs) ? kvs : [kvs];
    const maxLength = Math.max(..._kvs.map(x => x.key.length)) + 3;
    for (const { key, value } of _kvs)
        cif += mkName(category, key) + ''.padEnd(maxLength - key.length) + value + '\n';
    cif += '#\n';
    return cif;
}
function writeLoop(cif, category, loop, order) {
    const columnWidths = (() => {
        const ret = {};
        for (const k in loop) {
            let width = 0;
            loop[k].forEach(v => width = Math.max(width, v.toString().length));
            ret[k] = (width + 1);
        }
        return ret;
    })();
    cif += 'loop_\n';
    for (const k in loop)
        cif += mkName(category, k) + '\n';
    const numRows = rowCount(loop);
    if (order) {
        for (let row = 0; row < numRows; row++) {
            for (const k of order)
                cif += loop[k][row].toString().padEnd(columnWidths[k]);
        }
    }
    else {
        for (let row = 0; row < numRows; row++) {
            for (const k in loop) {
                const tk = k;
                cif += loop[tk][row].toString().padEnd(columnWidths[tk]);
            }
            cif += '\n';
        }
    }
    cif += '#\n';
    return cif;
}
var MmCifConverter;
(function (MmCifConverter) {
    function convert(pdb) {
        let cif = '';
        const entryId = pdbIdOrDefault(pdb.header.pdbId);
        cif = openDataFrame(cif, entryId);
        cif = writeDictionaryInfo(cif);
        cif = writeKeyValues(cif, 'entry', KeyValue('id', CifValue(entryId)));
        cif = writeKeyValues(cif, 'pdbx_database_status', [
            KeyValue('status_code', CifValue('REL')),
            KeyValue('entry_id', CifValue(entryId)),
            KeyValue('recvd_initial_deposition_date', pdbDateToCifDate(pdb.header.date)),
            KeyValue('deposit_site', NullCifValue('unknown')),
            KeyValue('process_site', NullCifValue('unknown'))
        ]);
        cif = writeAuthors(cif, pdb.authors);
        cif = writeKeyValues(cif, 'struct', [
            KeyValue('entry_id', CifValue(entryId)),
            KeyValue('title', pdb.titles[0] ? CifValue(pdb.titles[0]) : NullCifValue('empty')),
        ]);
        // Write refine and exptl categories if resolution is available from REMARK 2
        const resolution = extractResolutionFromRemark2(pdb.remarks);
        if (resolution !== null) {
            cif = writeExptl(cif, entryId, pdb.experimentalMethod);
            cif = writeRefine(cif, entryId, resolution);
        }
        cif = writeAtomTypes(cif, pdb.atoms);
        cif = writeAtoms(cif, pdb.atoms);
        return cif;
    }
    MmCifConverter.convert = convert;
})(MmCifConverter = exports.MmCifConverter || (exports.MmCifConverter = {}));
