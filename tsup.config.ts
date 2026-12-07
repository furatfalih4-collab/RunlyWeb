import { defineConfig } from 'tsup';
export default defineConfig({
  // node:sqlite is a prefix-only Node builtin; stripping the prefix breaks production startup.
  removeNodeProtocol: false,
});
