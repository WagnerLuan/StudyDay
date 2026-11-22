export interface TextRange {
    start: number;
    end: number;
}

const SYNONYM_GROUPS: string[][] = [
    ['lgpd', 'lei geral de protecao de dados', 'protecao de dados', '13.709', '13709'],
    ['drogas', 'lei de drogas', '11.343', '11343', 'entorpecentes', 'trafico de drogas'],
    ['rju', '8.112', '8112', 'regime juridico unico', 'estatuto dos servidores'],
    ['lia', 'improbidade', 'improbidade administrativa', '8.429', '8429', '14.230', '14230'],
    ['nllc', 'licitacoes', 'licitacao', '14.133', '14133', '8.666', '8666', 'contratos administrativos'],
    ['9.784', '9784', 'processo administrativo federal'],
    ['lai', 'acesso a informacao', '12.527', '12527'],
    ['cf', 'cf/88', 'cf88', 'constituicao federal', 'constituicao da republica'],
    ['cp', 'codigo penal', '2.848', '2848'],
    ['cpp', 'codigo de processo penal', '3.689', '3689', 'direito processual penal'],
    ['cpc', 'codigo de processo civil', '13.105', '13105'],
    ['cc', 'codigo civil', '10.406', '10406'],
    ['cdc', 'codigo de defesa do consumidor', '8.078', '8078'],
    ['ctn', 'codigo tributario nacional', '5.172', '5172'],
    ['ctb', 'codigo de transito brasileiro', '9.503', '9503'],
    ['clt', 'consolidacao das leis do trabalho', '5.452', '5452'],
    ['eca', 'estatuto da crianca e do adolescente', '8.069', '8069'],
    ['idoso', 'estatuto do idoso', 'estatuto da pessoa idosa', '10.741', '10741'],
    ['lbi', 'pcd', 'estatuto da pessoa com deficiencia', '13.146', '13146'],
    ['maria da penha', 'lei maria da penha', '11.340', '11340', 'violencia domestica'],
    ['lep', 'lei de execucao penal', 'execucao penal', '7.210', '7210'],
    ['desarmamento', 'estatuto do desarmamento', '10.826', '10826'],
    ['abuso de autoridade', '13.869', '13869'],
    ['tortura', '9.455', '9455'],
    ['hediondos', 'crimes hediondos', '8.072', '8072'],
    ['orcrim', 'organizacoes criminosas', '12.850', '12850'],
    ['lavagem de dinheiro', 'lavagem de capitais', '9.613', '9613'],
    ['interceptacao telefonica', '9.296', '9296'],
    ['jec', 'jecrim', 'juizados especiais', '9.099', '9099'],
    ['ms', 'mandado de seguranca', '12.016', '12016'],
    ['acp', 'acao civil publica', '7.347', '7347'],
    ['acao popular', '4.717', '4717'],
    ['lrf', 'lei de responsabilidade fiscal', 'responsabilidade fiscal', 'lc 101', '101/2000'],
    ['loa', 'lei orcamentaria anual'],
    ['ldo', 'lei de diretrizes orcamentarias'],
    ['ppa', 'plano plurianual'],
    ['lindb', 'introducao as normas do direito brasileiro', '4.657', '4657'],
    ['pad', 'processo administrativo disciplinar'],
    ['sus', 'sistema unico de saude', '8.080', '8080', '8.142', '8142'],
    ['pacote anticrime', 'anticrime', '13.964', '13964'],
    ['crimes ambientais', '9.605', '9605'],
    ['igualdade racial', 'estatuto da igualdade racial', '12.288', '12288'],
    ['estatuto da oab', '8.906', '8906'],
    ['rlm', 'raciocinio logico', 'raciocinio logico matematico'],
    ['ti', 'tecnologia da informacao'],
    ['tic', 'informatica'],
    ['so', 'sistema operacional', 'sistemas operacionais'],
    ['bd', 'banco de dados'],
    ['ia', 'inteligencia artificial'],
];

export const normalizeSearchText = (text: string): string => {
    if (!text) return '';
    return text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
};

const normalizeWithMap = (
    text: string,
    stripInterDigitDots = false
): { normalized: string; indexMap: number[] } => {
    let normalized = '';
    const indexMap: number[] = [];

    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (
            stripInterDigitDots &&
            ch === '.' &&
            i > 0 &&
            i < text.length - 1 &&
            /\d/.test(text[i - 1]) &&
            /\d/.test(text[i + 1])
        ) {
            continue;
        }
        const normChar = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        for (let j = 0; j < normChar.length; j++) {
            normalized += normChar[j];
            indexMap.push(i);
        }
    }

    return { normalized, indexMap };
};

const damerauLevenshtein = (a: string, b: string): number => {
    const lenA = a.length;
    const lenB = b.length;
    if (lenA === 0) return lenB;
    if (lenB === 0) return lenA;

    const dp: number[][] = Array.from({ length: lenA + 1 }, () => new Array(lenB + 1).fill(0));
    for (let i = 0; i <= lenA; i++) dp[i][0] = i;
    for (let j = 0; j <= lenB; j++) dp[0][j] = j;

    for (let i = 1; i <= lenA; i++) {
        for (let j = 1; j <= lenB; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            let val = Math.min(
                dp[i - 1][j] + 1,
                dp[i][j - 1] + 1,
                dp[i - 1][j - 1] + cost
            );
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                val = Math.min(val, dp[i - 2][j - 2] + cost);
            }
            dp[i][j] = val;
        }
    }

    return dp[lenA][lenB];
};

const getSynonymTermsForQuery = (normalizedQuery: string): string[] => {
    const results = new Set<string>();
    const compactQuery = normalizedQuery.replace(/\./g, '');
    const tokens = normalizedQuery.split(/\s+/).filter(Boolean);

    SYNONYM_GROUPS.forEach((group) => {
        const groupMatchesWhole = group.some(
            (term) =>
                term === normalizedQuery ||
                term.replace(/\./g, '') === compactQuery ||
                (normalizedQuery.length >= 3 && term.includes(normalizedQuery)) ||
                (normalizedQuery.length >= 4 && normalizedQuery.includes(term))
        );

        const groupMatchesToken = tokens.some((tok) => {
            const compactTok = tok.replace(/\./g, '');
            return group.some(
                (term) =>
                    term === tok ||
                    term.replace(/\./g, '') === compactTok ||
                    (tok.length >= 4 && term.startsWith(tok))
            );
        });

        if (groupMatchesWhole || groupMatchesToken) {
            group.forEach((term) => results.add(term));
        }
    });

    return Array.from(results);
};

interface WordSpan {
    word: string;
    start: number;
    end: number;
}

const extractWordsWithOriginalSpans = (text: string): WordSpan[] => {
    const spans: WordSpan[] = [];
    const regex = /[\p{L}\p{N}.]+/gu;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
        spans.push({
            word: normalizeSearchText(match[0]),
            start: match.index,
            end: match.index + match[0].length,
        });
    }
    return spans;
};

const findAllOccurrences = (
    text: string,
    needleNormalized: string,
    stripInterDigitDots = false
): TextRange[] => {
    if (!needleNormalized) return [];
    const { normalized, indexMap } = normalizeWithMap(text, stripInterDigitDots);
    const needle = stripInterDigitDots ? needleNormalized.replace(/\./g, '') : needleNormalized;
    if (!needle) return [];

    const ranges: TextRange[] = [];
    let searchFrom = 0;
    while (searchFrom <= normalized.length - needle.length) {
        const idx = normalized.indexOf(needle, searchFrom);
        if (idx === -1) break;
        const origStart = indexMap[idx];
        const origEnd = indexMap[idx + needle.length - 1] + 1;
        ranges.push({ start: origStart, end: origEnd });
        searchFrom = idx + needle.length;
    }
    return ranges;
};

const mergeRanges = (ranges: TextRange[]): TextRange[] => {
    if (ranges.length <= 1) return ranges;
    const sorted = [...ranges].sort((a, b) => a.start - b.start || a.end - b.end);
    const merged: TextRange[] = [sorted[0]];
    for (let i = 1; i < sorted.length; i++) {
        const prev = merged[merged.length - 1];
        const curr = sorted[i];
        if (curr.start <= prev.end) {
            prev.end = Math.max(prev.end, curr.end);
        } else {
            merged.push({ ...curr });
        }
    }
    return merged;
};

export interface SmartMatchResult {
    matched: boolean;
    ranges: TextRange[];
}

export const matchEditalText = (targetText: string, rawQuery: string): SmartMatchResult => {
    const normalizedQuery = normalizeSearchText(rawQuery);
    if (!normalizedQuery) return { matched: true, ranges: [] };
    if (!targetText) return { matched: false, ranges: [] };

    const ranges: TextRange[] = [];
    let matched = false;

    // 1. Direct normalized substring match (accent/case-insensitive + dot-insensitive numbers)
    const directHits = findAllOccurrences(targetText, normalizedQuery, false);
    if (directHits.length > 0) {
        matched = true;
        ranges.push(...directHits);
    }

    if (/\d/.test(normalizedQuery)) {
        const numericHits = findAllOccurrences(targetText, normalizedQuery, true);
        if (numericHits.length > 0) {
            matched = true;
            ranges.push(...numericHits);
        }
    }

    // 2. Synonym / sigla / law number expansion match
    const synonymTerms = getSynonymTermsForQuery(normalizedQuery);
    for (const term of synonymTerms) {
        const synHits = findAllOccurrences(targetText, term, /\d/.test(term));
        if (synHits.length > 0) {
            matched = true;
            ranges.push(...synHits);
        }
    }

    // 3. Multi-token & fuzzy word match (for typos like "licitassao", "constituisao", etc.)
    const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
    if (!matched && tokens.length > 0) {
        const wordSpans = extractWordsWithOriginalSpans(targetText);
        const tokenRanges: TextRange[] = [];
        let allTokensMatched = true;

        for (const token of tokens) {
            const directTokenHits = findAllOccurrences(targetText, token, /\d/.test(token));
            if (directTokenHits.length > 0) {
                tokenRanges.push(...directTokenHits);
                continue;
            }

            const tokenSynonyms = getSynonymTermsForQuery(token);
            let synTokenMatched = false;
            for (const syn of tokenSynonyms) {
                const hits = findAllOccurrences(targetText, syn, /\d/.test(syn));
                if (hits.length > 0) {
                    tokenRanges.push(...hits);
                    synTokenMatched = true;
                }
            }
            if (synTokenMatched) continue;

            // Fuzzy match only for tokens >= 4 chars to avoid short-word false positives
            if (token.length >= 4) {
                const maxDist = token.length >= 7 ? 2 : 1;
                let fuzzyFound = false;
                for (const span of wordSpans) {
                    const cleanWord = span.word.replace(/\.$/, '');
                    if (Math.abs(cleanWord.length - token.length) > maxDist) continue;
                    // Require matching initial character for 4-5 char words to keep precision high
                    if (token.length <= 5 && cleanWord[0] !== token[0]) continue;
                    const dist = damerauLevenshtein(token, cleanWord);
                    if (dist <= maxDist) {
                        tokenRanges.push({ start: span.start, end: span.end });
                        fuzzyFound = true;
                    }
                }
                if (fuzzyFound) continue;
            }

            allTokensMatched = false;
            break;
        }

        if (allTokensMatched && tokenRanges.length > 0) {
            matched = true;
            ranges.push(...tokenRanges);
        }
    }

    return {
        matched,
        ranges: mergeRanges(ranges),
    };
};
