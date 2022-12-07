import * as fs from 'fs';
import { MmCifConverter } from './mmcif-converter';
import { PdbParser } from './parser';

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
    const pdb = PdbParser.parse(str);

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

    const cif = MmCifConverter.convert(pdb.stru);

    console.log(cif);
}

main();
