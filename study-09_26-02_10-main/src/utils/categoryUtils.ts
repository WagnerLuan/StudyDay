/**
 * Extrai e limpa categorias a partir de strings JSON (ex: '["Teoria"]'),
 * strings separadas por vírgula ou arrays (inclusive aninhados),
 * eliminando colchetes, aspas residuais e duplicatas.
 */
export const parseCleanCategories = (raw: unknown): string[] => {
    const collect = (value: unknown): string[] => {
        if (value === null || value === undefined) return [];

        if (Array.isArray(value)) {
            return value.flatMap((item) => collect(item));
        }

        if (typeof value === 'string') {
            const trimmed = value.trim();
            if (!trimmed) return [];

            if (
                (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
                (trimmed.startsWith('"') && trimmed.endsWith('"'))
            ) {
                try {
                    const parsed = JSON.parse(trimmed);
                    if (Array.isArray(parsed) || (typeof parsed === 'string' && parsed !== trimmed)) {
                        return collect(parsed);
                    }
                } catch {
                    // Fallback abaixo remove colchetes e aspas residuais
                }
            }

            return trimmed
                .replace(/[\[\]"]/g, '')
                .split(',')
                .map((part) => part.trim())
                .filter(Boolean);
        }

        return [];
    };

    return Array.from(new Set(collect(raw)));
};
