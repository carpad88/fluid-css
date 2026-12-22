// Safe CSS minifier that preserves spaces around operators inside calc()
export function minifyCss(css) {
  return css
    .replace(/\/\*[^!][\s\S]*?\*\//g, "") // remove non-banner comments
    .replace(/\s+/g, " ")                  // collapse whitespace
    .replace(/\s*([{};,>~])\s*/g, "$1")    // trim around structural tokens
    .replace(/:\s+/g, ":")                 // trim only after ":" (".a :hover" is not ".a:hover")
    .replace(/;}/g, "}")                   // drop trailing semicolons
    .replace(/\(\s+/g, "(")                // trim after opening parens
    .replace(/\s+\)/g, ")")                // trim before closing parens
    .trim() + "\n";
}
