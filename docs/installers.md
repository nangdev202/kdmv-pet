# Po installers (Tauri)
- macOS Apple Silicon: `npm run tauri:build -- --bundles dmg` on a Mac with Rust and Node installed.
- macOS Intel: same command on an Intel Mac, or through the build workflow.
- Windows x64: on Windows with Rust, Node, Microsoft C++ build tools and WebView2, run `npm ci` then `npm run tauri:build -- --bundles nsis`.
- Output: `src-tauri/target/release/bundle/dmg/*.dmg` or `src-tauri/target/release/bundle/nsis/*.exe`.
- GitHub Actions → Build Po Tauri installers → Run workflow builds separate release artifacts. It does not publish a release. Download the appropriate artifact after its job succeeds.
- For local test bundles only, add `--debug`; those files are under `target/debug/bundle/`.
- Builds here are unsigned/not notarized for public distribution unless signing credentials are configured. Local Ollama and speech models are not shipped in the installers. Native voice and other outstanding Tauri migrations require separate verification.
