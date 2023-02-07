import Pdb from './pdb';
type PdbErrorSeverity = 'warning' | 'critical';
export declare namespace PdbParser {
    function parse(data: string): {
        stru: Pdb.Structure;
        issues: {
            lineNo: number;
            severity: PdbErrorSeverity;
            message: string;
        }[];
    };
}
export {};
//# sourceMappingURL=parser.d.ts.map