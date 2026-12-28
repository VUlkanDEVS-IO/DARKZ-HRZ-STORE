# Luau WebAssembly module

This compiled WebAssembly module is extracted from `luau-web@1.5.1`'s JSPI runtime (`src/lib/Luau.Web.JSPI.js`). It is imported as a `CompiledWasm` module so Cloudflare Workers can instantiate a precompiled module instead of compiling raw WASM bytes at request time.

The upstream MIT license is included in this directory.
