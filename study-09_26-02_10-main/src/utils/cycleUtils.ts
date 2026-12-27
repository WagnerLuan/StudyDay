import { StudySession } from '../../types';

/**
 * Regra única da verdade para conclusão de um item do ciclo de estudos:
 * um item só é concluído quando possui meta positiva e o tempo estudado
 * atingiu ou superou a meta atual configurada.
 */
export const isCycleSessionCompleted = (
    session: Pick<StudySession, 'studiedTime' | 'totalTime'>
): boolean => {
    const studiedMinutes = Math.max(0, Number(session.studiedTime) || 0);
    const targetMinutes = Math.max(0, Number(session.totalTime) || 0);
    return targetMinutes > 0 && studiedMinutes >= targetMinutes;
};

/**
 * Deduplica, preserva a ordem original do ciclo e separa as sessões entre
 * pendentes ("Sequência de Estudos") e concluídas ("Estudos Concluídos")
 * usando exclusivamente a comparação `studiedMinutes >= targetMinutes`.
 */
export const partitionCycleSessions = (
    sessions: StudySession[],
    orderReference: StudySession[] = []
): { pending: StudySession[]; completed: StudySession[] } => {
    const orderMap = new Map<string, number>();
    orderReference.forEach((session, index) => {
        if (session?.id && !orderMap.has(session.id)) {
            orderMap.set(session.id, index);
        }
    });

    const seenIds = new Set<string>();
    const uniqueSessions: StudySession[] = [];
    sessions.forEach((session) => {
        if (!session) return;
        if (session.id && seenIds.has(session.id)) return;
        if (session.id) seenIds.add(session.id);
        uniqueSessions.push(session);
    });

    const orderedSessions =
        orderMap.size > 0
            ? uniqueSessions
                  .map((session, fallbackIdx) => ({
                      session,
                      order: orderMap.has(session.id)
                          ? orderMap.get(session.id)!
                          : orderMap.size + fallbackIdx,
                  }))
                  .sort((a, b) => a.order - b.order)
                  .map((entry) => entry.session)
            : uniqueSessions;

    const pending: StudySession[] = [];
    const completed: StudySession[] = [];

    orderedSessions.forEach((session) => {
        const studiedMinutes = Math.max(0, Number(session.studiedTime) || 0);
        const targetMinutes = Math.max(0, Number(session.totalTime) || 0);
        const completedNow = isCycleSessionCompleted({
            studiedTime: studiedMinutes,
            totalTime: targetMinutes,
        });

        if (completedNow) {
            completed.push({
                ...session,
                studiedTime: studiedMinutes,
                totalTime: targetMinutes,
                status: 'Concluído',
            });
        } else {
            const { historyLogId: _removedLogId, ...rest } = session;
            pending.push({
                ...rest,
                studiedTime: studiedMinutes,
                totalTime: targetMinutes,
                status: 'Pendente',
            });
        }
    });

    return { pending, completed };
};
