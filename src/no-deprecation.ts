// Must be the first import of the entry point: it has to run before the
// dependencies load. node-fetch (through googleapis) uses `punycode` and
// `url.parse()`, and Node warns about both on stderr, where only this CLI's
// own messages belong.
process.noDeprecation = true;
