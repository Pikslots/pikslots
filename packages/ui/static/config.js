// Deployment settings, read by src/lib/config/runtime-config.ts. The Docker image replaces this
// file when the container starts, from PIKSLOTS_* environment variables. Left empty here, so dev
// and plain builds use the VITE_* values from the root .env.
window.__PIKSLOTS__ = {};
