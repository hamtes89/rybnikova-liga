export function downloadMatchResultPng(event) {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1080;
    const ctx = canvas.getContext('2d');

    // Pozadí – noční lední aréna
    const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
    grad.addColorStop(0, '#07111f');
    grad.addColorStop(0.5, '#0f294a');
    grad.addColorStop(1, '#07111f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1080);

    // Rámeček
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 8;
    ctx.strokeRect(48, 48, 984, 984);

    // Nadpis
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 42px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RYBNÍKOVÁ LIGA • VÝSLEDEK', 540, 150);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '32px system-ui, sans-serif';
    const dateStr = new Date(event.event_date).toLocaleDateString('cs-CZ');
    ctx.fillText(`${dateStr}  |  ${event.location || 'Rybník'}`, 540, 210);

    // Skóre
    ctx.fillStyle = '#f1f5f9';
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.fillText('MY', 280, 400);
    ctx.fillText((event.opponent_name || 'SOUPEŘ').toUpperCase(), 800, 400);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '900 180px system-ui, sans-serif';
    ctx.fillText(`${event.home_score ?? 0}`, 280, 600);
    ctx.fillStyle = '#f43f5e';
    ctx.fillText(`${event.away_score ?? 0}`, 800, 600);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 120px system-ui, sans-serif';
    ctx.fillText(':', 540, 585);

    // Střely
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '34px system-ui, sans-serif';
    ctx.fillText(`Střely na branku: ${event.home_shots ?? 0} : ${event.away_shots ?? 0}`, 540, 740);

    ctx.fillStyle = '#64748b';
    ctx.font = '28px system-ui, sans-serif';
    ctx.fillText('4v4 bez gólmana • Rybníková Liga', 540, 960);

    const link = document.createElement('a');
    link.download = `vysledek_${event.opponent_name || 'zapas'}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
}