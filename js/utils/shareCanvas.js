export function downloadMatchResultPng(event) {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1080;
    const ctx = canvas.getContext('2d');

    const drawContent = () => {
        // Lehký tmavý filtr, aby byl text vždy skvěle čitelný
        ctx.fillStyle = 'rgba(9, 13, 22, 0.55)';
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

        ctx.fillStyle = '#e2e8f0';
        ctx.font = '32px system-ui, sans-serif';
        const dateStr = new Date(event.event_date).toLocaleDateString('cs-CZ');
        ctx.fillText(`${dateStr}  |  Zimák Mělník`, 540, 210);

        // Skóre
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 54px system-ui, sans-serif';
        ctx.fillText('MY', 280, 410);
        ctx.fillText((event.opponent_name || 'SOUPEŘ').toUpperCase(), 800, 410);

        ctx.fillStyle = '#38bdf8';
        ctx.font = '900 185px system-ui, sans-serif';
        ctx.fillText(`${event.home_score ?? 0}`, 280, 610);
        ctx.fillStyle = '#f43f5e';
        ctx.fillText(`${event.away_score ?? 0}`, 800, 610);

        ctx.fillStyle = '#cbd5e1';
        ctx.font = 'bold 120px system-ui, sans-serif';
        ctx.fillText(':', 540, 595);

        // Střely
        ctx.fillStyle = '#f1f5f9';
        ctx.font = '34px system-ui, sans-serif';
        ctx.fillText(`Střely na branku: ${event.home_shots ?? 0} : ${event.away_shots ?? 0}`, 540, 750);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '28px system-ui, sans-serif';
        ctx.fillText('4v4 bez gólmana • Rybníková Liga', 540, 960);

        const link = document.createElement('a');
        link.download = `vysledek_${event.opponent_name || 'zapas'}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
    };

    const bg = new Image();
    bg.onload = () => {
        ctx.drawImage(bg, 0, 0, 1080, 1080);
        drawContent();
    };
    bg.onerror = () => {
        const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
        grad.addColorStop(0, '#090d16');
        grad.addColorStop(0.5, '#0f294a');
        grad.addColorStop(1, '#090d16');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 1080, 1080);
        drawContent();
    };
    bg.src = './assets/match-result-bg.png';
}