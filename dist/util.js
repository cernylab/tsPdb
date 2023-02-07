"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasWhitespace = exports.hasNewline = exports.capitalize = exports.SpaceCharCode = exports.CRCharCode = exports.NLCharCode = exports.TabCharCode = void 0;
exports.TabCharCode = 9;
exports.NLCharCode = 10;
exports.CRCharCode = 13;
exports.SpaceCharCode = 32;
function capitalize(s) {
    return s.length > 0 ? s[0].toUpperCase() + s.substring(1).toLowerCase() : s;
}
exports.capitalize = capitalize;
function hasNewline(s) {
    return s.indexOf('\n') >= 0;
}
exports.hasNewline = hasNewline;
function hasWhitespace(s) {
    for (let idx = 0; idx < s.length; idx++) {
        const cc = s.charCodeAt(idx);
        if (cc === exports.TabCharCode || cc === exports.NLCharCode || cc === exports.CRCharCode || cc === exports.SpaceCharCode)
            return true;
    }
    return false;
}
exports.hasWhitespace = hasWhitespace;
