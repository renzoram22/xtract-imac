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
    ],
    'products': [
        { 'amount': '1182051.50' },
        { 'amount': '31725.34' },
        { 'amount': '92713.15' }
    ]
};

const totalAmount = parseFloat(invoice.total_amount);
const subtotalSinIva = parseFloat(invoice.extras.subtotal_sin_iva);
const discountAmount = parseFloat(invoice.extras.discount_amount);

// Calcular subtotal desde productos
const subtotalDesdeProductos = invoice.products.reduce((sum, product) => {
    return sum + parseFloat(product.amount);
}, 0);

console.log('=== ANÁLISIS DETALLADO ===');
console.log('Total Xtract:', totalAmount.toLocaleString());
console.log('Subtotal sin IVA (campo):', subtotalSinIva.toLocaleString());
console.log('Subtotal desde productos:', subtotalDesdeProductos.toLocaleString());
console.log('Diferencia subtotal:', Math.abs(subtotalSinIva - subtotalDesdeProductos).toLocaleString());

// Sumar todos los impuestos
let sumaTodosImpuestos = 0;
invoice.taxes.forEach(tax => {
    sumaTodosImpuestos += parseFloat(tax.amount);
});

console.log('\n=== CÁLCULOS CON SUBTOTAL DESDE PRODUCTOS ===');
const totalCalculadoProductos = subtotalDesdeProductos + sumaTodosImpuestos - discountAmount;
const diferenciaProductos = Math.abs(totalAmount - totalCalculadoProductos);

console.log('Subtotal desde productos:', subtotalDesdeProductos.toLocaleString());
console.log('Todos los impuestos:', sumaTodosImpuestos.toLocaleString());
console.log('Descuento:', discountAmount.toLocaleString());
console.log('Total calculado:', totalCalculadoProductos.toLocaleString());
console.log('Diferencia:', diferenciaProductos.toLocaleString());

console.log('\n=== CÁLCULOS CON SUBTOTAL DEL CAMPO ===');
const totalCalculadoCampo = subtotalSinIva + sumaTodosImpuestos - discountAmount;
const diferenciaCampo = Math.abs(totalAmount - totalCalculadoCampo);

console.log('Subtotal del campo:', subtotalSinIva.toLocaleString());
console.log('Todos los impuestos:', sumaTodosImpuestos.toLocaleString());
console.log('Descuento:', discountAmount.toLocaleString());
console.log('Total calculado:', totalCalculadoCampo.toLocaleString());
console.log('Diferencia:', diferenciaCampo.toLocaleString());

// Verificar si el problema está en el redondeo
console.log('\n=== VERIFICACIÓN DE REDONDEO ===');
const sumaExacta = subtotalDesdeProductos + sumaTodosImpuestos - discountAmount;
console.log('Suma exacta:', sumaExacta);
console.log('Total Xtract:', totalAmount);
console.log('Diferencia exacta:', Math.abs(totalAmount - sumaExacta));
console.log('¿Es diferencia de redondeo?', Math.abs(totalAmount - sumaExacta) < 1);
















































