/**
 * Package identity test for the browser half.
 *
 * DSH's Web boot graph keys each client bundle by the installed package name,
 * while client.js registers its factory with a literal id. A rename at
 * publish time must update both, or the browser reports "loaded without
 * registering <package>" and the plugin never activates.
 */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
const clientSource = await readFile(new URL('../client.js', import.meta.url), 'utf8')
const patchSource = await readFile(new URL('../cordis.patch.yml', import.meta.url), 'utf8')

const registered = /window\.__ModuleLoader__\.load\(\{\s*id:\s*['"]([^'"]+)['"]/.exec(clientSource)
assert.ok(registered, 'client.js must register a factory through window.__ModuleLoader__.load')
assert.equal(registered[1], packageJson.name, 'client module id must equal the installed package name')

const rowName = /^\s*name:\s*['"]?([^'"\s#]+)['"]?\s*$/m.exec(patchSource)
assert.ok(rowName, 'cordis.patch.yml must name the bundle entry it inserts')
assert.equal(rowName[1], packageJson.name, 'cordis.patch.yml entry must reference the installed package name')

assert.equal(packageJson.dsh?.client?.platform, 'web', 'the client half must target the web platform')
assert.equal(packageJson.exports?.['./client'], './client.js', 'the ./client export must point at client.js')

console.log('CLIENT MODULE ID TEST PASSED')
