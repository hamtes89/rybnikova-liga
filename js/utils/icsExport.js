function toIcsDate(iso) {
    return new Date(iso).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
}

export function downloadEventIcs(event) {
    const start = new Date(event.event_date);
    const end = new Date(start.getTime() + 90 * 60 * 1000); // default 90 min
    const ics = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Rybnikova Liga//CZ',
        'BEGIN:VEVENT',
        `UID:${event.id}@rybnikova-liga`,
        `DTSTAMP:${toIcsDate(new Date().toISOString())}`,
        `DTSTART:${toIcsDate(start.toISOString())}`,
        `DTEND:${toIcsDate(end.toISOString())}`,
        `SUMMARY:${event.title}`,
        `LOCATION:${event.location || 'Rybník'}`,
        `DESCRIPTION:${event.type === 'match' ? 'Nedělní zápas 4v4' : 'Čtvrteční trénink'}`,
        'END:VEVENT',
        'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${event.title.replace(/\s+/g, '_')}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}