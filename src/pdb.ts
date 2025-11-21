export namespace Pdb {
    export type AtomKind = 'ATOM'|'HETATM';
    export type Atom = {
        kind: AtomKind,
        id: number,
        name: string,
        residue: string,
        chain: string,
        resNo: number,
        insCode: string,
        altPos: string,
        x: number,
        y: number,
        z: number,
        occupancy: number,
        tempFactor?: number,
        element?: string,
        charge?: string,
        modelNum: number,
    };

    export type Date = {
        year: number,
        month: number,
        date: number,
    }
    export function Date(year: number, month: number, date: number) {
        return { year, month, date };
    }

    export type Structure = {
        atoms: Atom[],
        header: {
            classification: string,
            date: Date,
            pdbId: string,
        },
        titles: string[];
        authors: string[];
        splitInto: string[];
        obsoletes: {
            date: Date,
            obsoletedId: string,
            obsoletingIds: string[],
        }[],
        remarks: Map<number, string>,
        supersedes: {
            supersedingId: string,
            supersededIds: string[],
        }[],
        numberOfModels: number,
        experimentalMethod: string | null,
    };
}
