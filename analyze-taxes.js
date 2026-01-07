const invoice = {
    'total_amount': '1636336.00',
    'extras': {
        'subtotal_sin_iva': '1182051.50',
        'discount_amount': '0.00'
    },
    'taxes': [
        { 'key': 'iva_21', 'amount': '244629.63' },
        { 'key': 'iva_27', 'amount': '13195.94' },
        { 'key': 'impuestos_internos', 'amount': '111.44' },
        { 'key': 'percepcion_iva_rg_2048', 'amount': '36413.31' },
        { 'key': 'percepciones_iibb_caba', 'amount': '34104.12' },
        { 'key': 'percepciones_rio_negro', 'amount': '220.49' },
        { 'key': 'percepciones_iibb_bs_as', 'amount': '1171.08' }
    ]
};

const totalAmount = parseFloat(invoice.total_amount);
const subtotalSinIva = parseFloat(invoice.extras.subtotal_sin_iva);
const discountAmount = parseFloat(invoice.extras.discount_amount);

// OPCIÓN 1: Tratamiento actual (impuestos internos separados)
let sumaImpuestosInternos = 0;
let sumaImpuestosExternos = 0;

invoice.taxes.forEach(tax => {
    const amount = parseFloat(tax.amount);
    if (tax.key === 'impuestos_internos') {
        sumaImpuestosInternos += amount;
    } else {
        sumaImpuestosExternos += amount;
    }
});

const totalCalculado1 = subtotalSinIva + sumaImpuestosInternos + sumaImpuestosExternos - discountAmount;
const diferencia1 = Math.abs(totalAmount - totalCalculado1);

console.log('=== OPCIÓN 1: Impuestos internos separados ===');
console.log('Subtotal sin IVA:', subtotalSinIva.toLocaleString());
console.log('Impuestos internos:', sumaImpuestosInternos.toLocaleString());
console.log('Impuestos externos:', sumaImpuestosExternos.toLocaleString());
console.log('Total calculado:', totalCalculado1.toLocaleString());
console.log('Diferencia:', diferencia1.toLocaleString());

// OPCIÓN 2: Todos los impuestos juntos
let sumaTodosImpuestos = 0;
invoice.taxes.forEach(tax => {
    sumaTodosImpuestos += parseFloat(tax.amount);
});

const totalCalculado2 = subtotalSinIva + sumaTodosImpuestos - discountAmount;
const diferencia2 = Math.abs(totalAmount - totalCalculado2);

console.log('\n=== OPCIÓN 2: Todos los impuestos juntos ===');
console.log('Subtotal sin IVA:', subtotalSinIva.toLocaleString());
console.log('Todos los impuestos:', sumaTodosImpuestos.toLocaleString());
console.log('Total calculado:', totalCalculado2.toLocaleString());
console.log('Diferencia:', diferencia2.toLocaleString());

// OPCIÓN 3: Solo impuestos externos (ignorar internos)
const totalCalculado3 = subtotalSinIva + sumaImpuestosExternos - discountAmount;
const diferencia3 = Math.abs(totalAmount - totalCalculado3);

console.log('\n=== OPCIÓN 3: Solo impuestos externos ===');
console.log('Subtotal sin IVA:', subtotalSinIva.toLocaleString());
console.log('Solo impuestos externos:', sumaImpuestosExternos.toLocaleString());
console.log('Total calculado:', totalCalculado3.toLocaleString());
console.log('Diferencia:', diferencia3.toLocaleString());

console.log('\n=== RESUMEN ===');
console.log('Total Xtract:', totalAmount.toLocaleString());
console.log('Opción 1 (actual):', diferencia1.toLocaleString());
console.log('Opción 2 (todos):', diferencia2.toLocaleString());
console.log('Opción 3 (solo externos):', diferencia3.toLocaleString());

// OPCIÓN 4: Verificar si el subtotal_sin_iva ya incluye impuestos internos
const totalCalculado4 = subtotalSinIva + sumaImpuestosExternos - discountAmount;
const diferencia4 = Math.abs(totalAmount - totalCalculado4);

console.log('\n=== OPCIÓN 4: Subtotal ya incluye impuestos internos ===');
console.log('Subtotal sin IVA (puede incluir internos):', subtotalSinIva.toLocaleString());
console.log('Solo impuestos externos:', sumaImpuestosExternos.toLocaleString());
console.log('Total calculado:', totalCalculado4.toLocaleString());
console.log('Diferencia:', diferencia4.toLocaleString());






