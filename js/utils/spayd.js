export function czechAccountToIban(input) {
    const clean = String(input || '').replace(/\s+/g, '').toUpperCase();
    if (clean.startsWith('CZ') && clean.length >= 20) return clean;

    const match = clean.match(/^(?:(\d{1,6})-)?(\d{1,10})\/(\d{4})$/);
    if (!match) return null;

    const prefix = (match[1] || '').padStart(6, '0');
    const number = match[2].padStart(10, '0');
    const bank = match[3];
    const bban = bank + prefix + number;
    const numeric = BigInt(bban + '123500'); // CZ00 -> 123500
    const check = String(98n - (numeric % 97n)).padStart(2, '0');
    return 'CZ' + check + bban;
}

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