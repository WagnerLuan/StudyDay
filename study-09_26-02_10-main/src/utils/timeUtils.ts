export const parseTimeToMinutes = (timeStr: string): number => {
    if (!timeStr || timeStr === '-') return 0;

    // Tenta formatar HH:MM:SS ou HH:MM (de input type="time" ou timer)
    const colonMatch = timeStr.match(/(\d+):(\d+)(:(\d+))?/);
    if (colonMatch) {
        const hours = parseInt(colonMatch[1], 10) || 0;
        const minutes = parseInt(colonMatch[2], 10) || 0;
        const seconds = parseInt(colonMatch[4], 10) || 0; // colonMatch[4] é segundos se presente
        return hours * 60 + minutes + Math.round(seconds / 60); // Arredonda segundos para o minuto mais próximo
    }

    // Tenta formatar HHh MMm (de logs de histórico ou display formatado)
    let hours = 0, minutes = 0;
    const hMatch = timeStr.match(/(\d+)h/);
    const mMatch = timeStr.match(/(\d+)m/);
    if (hMatch) hours = parseInt(hMatch[1], 10);
    if (mMatch) minutes = parseInt(mMatch[1], 10);
    return hours * 60 + minutes;
};

export const formatarDuracaoHHMM = (totalMinutes: number): string => {
    const safe = Math.max(0, Math.floor(Number(totalMinutes) || 0));
    const hours = Math.floor(safe / 60);
    const minutes = safe % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
};

export const formatarDuracaoHHMMSS = (totalMinutes?: number | null): string => {
    const safe = Math.floor(Number(totalMinutes) || 0);
    if (!Number.isFinite(safe) || safe <= 0) return '00:00:00';
    const clampedHours = Math.min(23, Math.floor(safe / 60));
    const minutes = safe % 60;
    return `${String(clampedHours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00`;
};

export const normalizeStudyTimeHHMMSS = (rawTime?: string | null): string => {
    if (!rawTime || typeof rawTime !== 'string') return '00:00:00';
    const trimmed = rawTime.trim();
    const match = trimmed.match(/^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/);
    if (!match) return '00:00:00';

    const hours = Math.min(23, Math.max(0, parseInt(match[1], 10) || 0));
    const minutes = Math.min(59, Math.max(0, parseInt(match[2], 10) || 0));
    const seconds = Math.min(59, Math.max(0, parseInt(match[3], 10) || 0));
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};