"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs = __importStar(require("fs"));
const mmcif_converter_1 = require("./mmcif-converter");
const parser_1 = require("./parser");
function main() {
    const filePath = process.argv[2];
    if (!filePath) {
        console.error('No PDB file');
        process.exit(1);
    }
    const stats = fs.statSync(filePath);
    if (stats.size < 1) {
        console.error('PDB file appears to be empty');
        process.exit(1);
    }
    const buffer = new Uint8Array(stats.size);
    const fh = fs.openSync(filePath, 'r');
    const bytesRead = fs.readSync(fh, buffer);
    while (bytesRead !== stats.size) {
        console.error(`Input file is ${stats.size} long but we read ${bytesRead} bytes`);
        process.exit(1);
    }
    const str = new TextDecoder().decode(buffer);
    const pdb = parser_1.PdbParser.parse(str);
    const criticals = pdb.issues.filter(i => i.severity === 'critical');
    const warnings = pdb.issues.filter(i => i.severity === 'warning');
    if (criticals.length > 0) {
        console.error('Input file contains critical errors, refusing to continue.');
        criticals.forEach(c => console.log(`Line ${c.lineNo.toString().padStart(4)}: ${c.message}`));
        process.exit(1);
    }
    if (warnings.length > 0) {
        console.log('# Input file contains recoverable errors. Proceed with caution.');
        warnings.forEach(w => console.log(`# Line ${w.lineNo.toString().padEnd(4)}: ${w.message}`));
    }
    const cif = mmcif_converter_1.MmCifConverter.convert(pdb.stru);
    console.log(cif);
}
main();
