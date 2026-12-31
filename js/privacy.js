// Mask likely credentials before displaying, storing or exporting local text, without shifting line numbers.
const hidden = '[REDACTED]';
const privateKey = /-----BEGIN [\w -]{0,40}PRIVATE KEY-----[\s\S]*?(?:-----END [\w -]{0,40}PRIVATE KEY-----|$)/gi;
const names = [
  'api[ _-]?key', 'pass(?:word|wd)?', 'pwd', 'authorization',
  'secret(?:[ _-]?key)?', 'client[ _-]?secret', 'private[ _-]?key',
  'access[ _-]?key(?:[ _-]?id)?', '(?:(?:auth|access|refresh|api|private)[ _-]?)?token'
];
const credential = String.raw`(?:[\w.-]{1,60}[._-])?(?:${names.join('|')})`;
const assigned = new RegExp(
  String.raw`(\b${credential}["'\x60]?[ \t]*[:=][ \t]*|--${credential}[ \t]+)\S.*`, 'gi'
);
const urlLogin = /(\b[a-z][a-z0-9+.-]{0,24}:\/\/)[^\s/?#]+@/gi;
const bearer = /(\bBearer[ \t]+)[a-z0-9._+/=-]{8,}/gi;
const basic = /(\bBasic[ \t]+)(?=[a-z]*[A-Z0-9+/=])[a-zA-Z0-9+/]{8,}={0,2}/g;
const providerToken = /\b(?:gh[pousr]_|github_pat_|glpat-|xox[baprs]-|sk-|(?:sk|rk)_(?:live|test)_|AIza|AKIA|ASIA|npm_|pypi-)[a-zA-Z0-9_-]{10,}/g;
const jwt = /\beyJ[\w-]{4,}\.[\w-]+\.[\w-]+/g;

export function maskSecrets(text) {
  return String(text ?? '')
    .replace(privateKey, block => block.replace(/[^\r\n]+/g, hidden))
    .replace(urlLogin, `$1${hidden}@`)
    .replace(assigned, `$1${hidden}`)
    .replace(bearer, `$1${hidden}`)
    .replace(basic, `$1${hidden}`)
    .replace(providerToken, hidden)
    .replace(jwt, hidden);
}
