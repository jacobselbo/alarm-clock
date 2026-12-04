import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const FRONTEND_DIR = path.resolve(__dirname, '..')
const INPUT_DIR = path.join(FRONTEND_DIR, 'src', 'assets', 'pixelart')
const OUTPUT_DIR = path.join(FRONTEND_DIR, 'src', 'assets', 'pixelart_exports')

function findAsepriteBinary() {
  if (process.env.ASEPRITE_BIN) {
    return process.env.ASEPRITE_BIN
  }

  try {
    const cmd = process.platform === 'win32' ? 'where' : 'which'
    const resolved = execFileSync(cmd, ['aseprite'], { encoding: 'utf8' }).trim().split(/\r?\n/)[0]
    if (resolved) return resolved
  } catch {
    // Not on PATH; check common install locations below
  }

  const candidates = [
    '/Applications/Aseprite.app/Contents/MacOS/aseprite',
    path.join(
      os.homedir(),
      'Library/Application Support/Steam/steamapps/common/Aseprite/Aseprite.app/Contents/MacOS/aseprite'
    ),
    '/usr/bin/aseprite',
    '/usr/local/bin/aseprite',
    'C:\\Program Files\\Aseprite\\aseprite.exe',
    'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Aseprite\\aseprite.exe',
  ]

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate
    }
  }

  return null
}

function getAsepriteFrameCount(filePath) {
  try {
    const fd = fs.openSync(filePath, 'r')
    const header = Buffer.alloc(8)
    const bytesRead = fs.readSync(fd, header, 0, 8, 0)
    fs.closeSync(fd)
    if (bytesRead < 8) return 1
    const magic = header.readUInt16LE(4)
    if (magic !== 0xa5e0) return 1
    return header.readUInt16LE(6)
  } catch {
    return 1
  }
}

function collectAsepriteFiles(dir) {
  if (!fs.existsSync(dir)) return []
  const results = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...collectAsepriteFiles(fullPath))
    } else if (entry.isFile() && /\.(ase|aseprite)$/i.test(entry.name)) {
      results.push(fullPath)
    }
  }
  return results
}

function main() {
  const asepriteBin = findAsepriteBinary()
  if (!asepriteBin) {
    console.error(
      'Error: Aseprite CLI not found. Add `aseprite` to your PATH or set ASEPRITE_BIN=/path/to/aseprite.'
    )
    process.exit(1)
  }

  const files = collectAsepriteFiles(INPUT_DIR)
  if (files.length === 0) {
    console.log(`No .ase or .aseprite files found in ${INPUT_DIR}`)
    return
  }

  fs.mkdirSync(OUTPUT_DIR, { recursive: true })

  for (const inputFile of files) {
    const relPath = path.relative(INPUT_DIR, inputFile)
    const frameCount = getAsepriteFrameCount(inputFile)
    const ext = frameCount > 1 ? '.gif' : '.png'
    const outRel = relPath.replace(/\.(ase|aseprite)$/i, ext)
    const outputFile = path.join(OUTPUT_DIR, outRel)

    fs.mkdirSync(path.dirname(outputFile), { recursive: true })
    execFileSync(asepriteBin, ['-b', inputFile, '--save-as', outputFile], {
      stdio: 'inherit',
    })
    console.log(`Exported ${relPath} -> ${outRel} (${frameCount} frame${frameCount === 1 ? '' : 's'})`)
  }
}

main()
