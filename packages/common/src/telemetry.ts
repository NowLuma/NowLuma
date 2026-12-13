// Sentry needs a URL for symbolication. Match its RewriteFrames convention for both
// the stack and the debug image without disclosing the origin or installation path.
export function sourceFile(path: string): string {
    const file = path.split(/[?#]/, 1)[0];
    return 'app:///' + file.slice(Math.max(file.lastIndexOf('/'), file.lastIndexOf('\\')) + 1);
}

// Deny sensitive inputs at collection time, before SDK enrichment or serialization.
export const diagnosticCollection = {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    databaseQueryData: false,
    stackFrameVariables: false,
    frameContextLines: 0,
    graphQL: { document: false, variables: false },
    genAI: { inputs: false, outputs: false },
    mcp: { inputs: false, outputs: false },
    queues: false,
};
