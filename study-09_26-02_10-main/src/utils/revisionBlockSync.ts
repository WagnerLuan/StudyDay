import { Revision, StudyBlock, StudyPlan } from '../../types';
import { stripTopicPrefix } from './topicUtils';

const normalizeText = (raw?: string | null): string => {
    if (!raw || typeof raw !== 'string') return '';
    return raw
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ');
};

const normalizeTopicKey = (raw?: string | null): string => {
    if (!raw || typeof raw !== 'string') return '';
    const stripped = stripTopicPrefix(raw);
    const key = normalizeText(stripped || raw);
    if (!key || key === 'topico') return '';
    return key;
};

export const formatReviewScheduleText = (diffDays: number): string => {
    const safeDays = Math.max(0, Math.round(diffDays));
    return `Revisão agendada para ${safeDays} ${safeDays === 1 ? 'dia' : 'dias'} após o estudo.`;
};

export const parseYYYYMMDD = (dateStr?: string | null): Date | null => {
    if (!dateStr) return null;
    const clean = dateStr.split('T')[0];
    const parts = clean.split('-').map(Number);
    if (parts.length !== 3 || parts.some(n => Number.isNaN(n))) return null;
    const [year, month, day] = parts;
    const date = new Date(year, month - 1, day);
    date.setHours(0, 0, 0, 0);
    return Number.isNaN(date.getTime()) ? null : date;
};

export const parseStudyDateDDMMYYYY = (dateStr?: string | null): Date | null => {
    if (!dateStr) return null;
    const parts = dateStr.trim().split('/').map(Number);
    if (parts.length !== 3 || parts.some(n => Number.isNaN(n))) return null;
    const [day, month, year] = parts;
    const date = new Date(year, month - 1, day);
    date.setHours(0, 0, 0, 0);
    return Number.isNaN(date.getTime()) ? null : date;
};

/**
 * Calcula a diferença em dias entre a data agendada da revisão (YYYY-MM-DD)
 * e a data original do estudo (DD/MM/YYYY), imune a horário de verão.
 */
export const calculateDiffDaysFromStudyDate = (
    dueDateYYYYMMDD?: string | null,
    studyDateDDMMYYYY?: string | null
): number | null => {
    const dueDate = parseYYYYMMDD(dueDateYYYYMMDD);
    const studyDate = parseStudyDateDDMMYYYY(studyDateDDMMYYYY);
    if (!dueDate || !studyDate) return null;

    const msPerDay = 1000 * 60 * 60 * 24;
    const dueUtc = Date.UTC(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate());
    const studyUtc = Date.UTC(studyDate.getFullYear(), studyDate.getMonth(), studyDate.getDate());
    return Math.round((dueUtc - studyUtc) / msPerDay);
};

export const parseBlockCategories = (rawType?: string | string[]): string[] => {
    if (!rawType) return [];
    let parsed: string[] = [];
    if (Array.isArray(rawType)) {
        parsed = rawType;
    } else if (typeof rawType === 'string') {
        const trimmed = rawType.trim();
        if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
            try {
                parsed = JSON.parse(trimmed);
            } catch {
                parsed = trimmed.replace(/[\[\]"]/g, '').split(',').map(c => c.trim());
            }
        } else {
            parsed = trimmed.split(',').map(c => c.trim());
        }
    }
    return parsed.map(c => String(c).replace(/"/g, '').trim()).filter(Boolean);
};

export const isRevisionBlock = (block?: Partial<StudyBlock> | null): boolean => {
    if (!block) return false;
    const categories = parseBlockCategories(block.type);
    return categories.some(cat => normalizeText(cat) === 'revisao');
};

/**
 * Localiza a revisão vinculada a um bloco de revisão:
 * 1. Vínculo direto por `revision.originalLogInfo.block_id === block.id`.
 * 2. Fallback determinístico para revisões legadas (plano + disciplina + tópico + data original).
 */
export const findMatchingRevisionForBlock = (
    block: StudyBlock,
    plans: StudyPlan[]
): Revision | null => {
    const allRevisions: Revision[] = plans.flatMap(p =>
        p.disciplines.flatMap(d => d.revisions || [])
    );

    // 1. Vínculo direto por block_id salvo em original_log_info
    const directMatch = allRevisions.find(
        rev => rev.originalLogInfo?.block_id === block.id
    );
    if (directMatch) return directMatch;

    // 2. Fallback determinístico para blocos/revisões criados antes do vínculo por block_id
    if (!block.specific_date || !block.discipline_id) return null;

    const blockTopicKey = normalizeTopicKey(block.topic_name);
    const matches = allRevisions.filter(rev => {
        if (rev.status !== 'Programada') return false;
        if (rev.dueDate !== block.specific_date) return false;
        if (rev.disciplineId !== block.discipline_id) return false;
        if (block.plan_id && rev.planId !== block.plan_id) return false;
        if (blockTopicKey) {
            const revTopicKey = normalizeTopicKey(rev.topicName);
            if (revTopicKey && revTopicKey !== blockTopicKey) return false;
        }
        return true;
    });

    if (matches.length === 1) return matches[0];
    if (matches.length > 1) {
        // Prioriza correspondência exata do texto "Revisão agendada para ..." quando houver mais de uma
        const exactTopic = matches.find(
            rev => normalizeTopicKey(rev.topicName) === blockTopicKey
        );
        return exactTopic || matches[0];
    }

    return null;
};

/**
 * Localiza o bloco de revisão vinculado a uma revisão:
 * 1. Vínculo direto por `block.id === revision.originalLogInfo.block_id`.
 * 2. Fallback determinístico para revisões legadas (tipo Revisão + plano + disciplina + tópico + data agendada).
 */
export const findMatchingBlockForRevision = (
    revision: Revision,
    blocks: StudyBlock[]
): StudyBlock | null => {
    // 1. Vínculo direto por block_id
    if (revision.originalLogInfo?.block_id) {
        const directMatch = blocks.find(
            block => block.id === revision.originalLogInfo.block_id
        );
        if (directMatch) return directMatch;
    }

    // 2. Fallback determinístico para revisões legadas
    const revTopicKey = normalizeTopicKey(revision.topicName);
    const matches = blocks.filter(block => {
        if (!isRevisionBlock(block)) return false;
        if (!block.specific_date || block.specific_date !== revision.dueDate) return false;
        if (block.discipline_id !== revision.disciplineId) return false;
        if (block.plan_id && revision.planId && block.plan_id !== revision.planId) return false;
        if (revTopicKey) {
            const blockTopicKey = normalizeTopicKey(block.topic_name);
            if (blockTopicKey && blockTopicKey !== revTopicKey) return false;
        }
        return true;
    });

    if (matches.length === 1) return matches[0];
    if (matches.length > 1) {
        const exactTopic = matches.find(
            block => normalizeTopicKey(block.topic_name) === revTopicKey
        );
        return exactTopic || matches[0];
    }

    return null;
};
