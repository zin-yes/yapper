// Generates build/icon.png and build/icon.ico from an inline SVG.
// Run with: npm run icons  (node --experimental-strip-types scripts/make-icons.ts)
import sharp from 'sharp'
import toIco from 'to-ico'
import { mkdir, writeFile } from 'fs/promises'
import { join } from 'path'

const ICON_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#10b981"/>
      <stop offset="1" stop-color="#059669"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="#0b0b0f"/>
  <path d="M96 176c0-26 21-48 48-48h160c26 0 48 22 48 48v96c0 26-22 48-48 48h-86l-66 52v-52h-8c-27 0-48-22-48-48z"
        fill="url(#g)"/>
  <g stroke="#0b0b0f" stroke-width="22" stroke-linecap="round">
    <line x1="176" y1="200" x2="176" y2="248"/>
    <line x1="224" y1="184" x2="224" y2="264"/>
    <line x1="272" y1="200" x2="272" y2="248"/>
  </g>
  <g stroke="url(#g)" stroke-width="20" stroke-linecap="round" fill="none">
    <path d="M392 196c20 20 20 100 0 120"/>
    <path d="M428 168c40 44 40 132 0 176"/>
  </g>
</svg>`

const SIZES = [16, 24, 32, 48, 64, 128, 256]

async function main(): Promise<void> {
  const buildDir = join(import.meta.dirname, '..', 'build')
  await mkdir(buildDir, { recursive: true })
  const svg = Buffer.from(ICON_SVG)

  await sharp(svg).resize(512, 512).png().toFile(join(buildDir, 'icon.png'))

  const pngs = await Promise.all(
    SIZES.map((s) => sharp(svg).resize(s, s).png().toBuffer())
  )
  const ico = await toIco(pngs)
  await writeFile(join(buildDir, 'icon.ico'), ico)

  console.log(`Wrote build/icon.png and build/icon.ico (${SIZES.join(', ')})`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
