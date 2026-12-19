export function buildSpaydString({ iban, amount, message }) {
    const cleanIban = String(iban || '').replace(/\s+/g, '').toUpperCase();
    const formattedAmount = Number(amount || 0).toFixed(2);
    const cleanMsg = String(message || 'Rybnikova liga')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\*/g, ' ')
        .slice(0, 60);

    return `SPD*1.0*ACC:${cleanIban}*AM:${formattedAmount}*CC:CZK*MSG:${cleanMsg}`;
}