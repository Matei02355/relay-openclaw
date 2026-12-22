import { existsSync, readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'

export function records(dir) {
  function file(name) {
    return join(dir, name + '.json')
  }
  return {
    read(name) {
      return existsSync(file(name)) ? JSON.parse(readFileSync(file(name), 'utf8')) : null
    },
    write(name, value) {
      const temp = file(name) + '.new'
      writeFileSync(temp, JSON.stringify(value), { mode: 0o600 })
      renameSync(temp, file(name))
    },
    clear(name) {
      rmSync(file(name), { force: true })
    },
  }
}
