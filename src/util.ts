export const TabCharCode   =  9;
export const NLCharCode    = 10;
export const CRCharCode    = 13;
export const SpaceCharCode = 32;

export function capitalize(s: string) {
    return s.length > 0 ? s[0].toUpperCase() + s.substring(1).toLowerCase() : s;
}

export function hasNewline(s: string) {
    return s.indexOf('\n') >= 0;
}

export function hasWhitespace(s: string) {
    for (let idx = 0; idx < s.length; idx++) {
        const cc = s.charCodeAt(idx);
        if (cc === TabCharCode || cc === NLCharCode || cc === CRCharCode || cc === SpaceCharCode)
            return true;
    }

    return false;
}
