import Pdb from './pdb';
export declare namespace PdbParser {
    type ErrorSeverity = 'none' | 'warning' | 'critical';
    function compareErrorSeverity(a: ErrorSeverity, b: ErrorSeverity): 0 | 1 | -1 | undefined;
    function parse(data: string): {
        stru: Pdb.Structure;
        issues: {
            lineNo: number;
            severity: ErrorSeverity;
            message: string;
        }[];
    };
}
//# sourceMappingURL=parser.d.ts.map