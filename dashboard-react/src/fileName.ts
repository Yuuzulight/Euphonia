// Last path segment, for either separator (source_path is a Windows path on Windows).
export const fileNameOf = (p: string): string => p.split(/[/\u005c]/).pop()!;
