const KEY = 'rybnik_offline_match_queue_v1';

export function loadQueue() {
    try {
        return JSON.parse(localStorage.getItem(KEY) || '[]');
    } catch {
        return [];
    }
}

export function enqueueEvent(payload) {
    const queue = loadQueue();
    queue.push(payload);
    localStorage.setItem(KEY, JSON.stringify(queue));
    return queue.length;
}

export async function flushQueue(supabaseClient) {
    const queue = loadQueue();
    if (!queue.length) return { sent: 0, remaining: 0 };

    const remaining = [];
    let sent = 0;

    for (const item of queue) {
        try {
            const { error } = await supabaseClient.rpc('log_match_event_with_token', item);
            if (error) {
                if (String(error.message).includes('token')) {
                    // Neplatný token – neposílat dokola
                    continue;
                }
                remaining.push(item);
            } else {
                sent++;
            }
        } catch {
            remaining.push(item);
        }
    }

    localStorage.setItem(KEY, JSON.stringify(remaining));
    return { sent, remaining: remaining.length };
}