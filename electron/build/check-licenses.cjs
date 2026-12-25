const { readFileSync } = require("node:fs")
const { join, basename } = require("node:path")

// Check the actual Windows payload before electron-builder creates the installer.
module.exports = async ({ appOutDir, electronPlatformName }) => {
  if (electronPlatformName !== "win32") return
  for (const source of ["NOTICE", "LICENSE", "LICENSES/GPL-3.0.txt", "THIRD-PARTY-NOTICES.md"]) {
    const expected = readFileSync(join(__dirname, "../..", source))
    const packed = readFileSync(join(appOutDir, "resources/licenses", basename(source)))
    if (!expected.length || !expected.equals(packed)) {
      throw new Error("Missing or altered license resource " + source)
    }
  }
}
