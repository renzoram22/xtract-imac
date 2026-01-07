const axios = require('axios');
const config = require('./config');

/**
 * Script para inspeccionar la estructura de datos de Xtract
 */
async function inspectXtractData() {
    console.log('🔍 INSPECCIONANDO ESTRUCTURA DE DATOS DE XTRACT\n');
    
    try {
        // Obtener solo 1 invoice para inspeccionar
        const sourceUrl = 'https://api.xtract.app/api/v1/invoices?page=&per_page=1';
        
        console.log(`📥 Obteniendo datos desde: ${sourceUrl}`);
        
        const response = await axios.get(sourceUrl, {
            headers: {
                'Authorization': `Bearer ${config.sourceApi.token}`,
                'Content-Type': 'application/json'
            },
            timeout: config.request.timeout
        });
        
        if (!response.data || !response.data.data || response.data.data.length === 0) {
            console.log('❌ No se recibieron datos de Xtract');
            return;
        }
        
        const invoice = response.data.data[0];
        console.log(`✅ Invoice obtenido: ${invoice.invoice_number || invoice.number || 'SIN_NUMERO'}\n`);
        
        // Mostrar estructura completa del invoice
        console.log('📋 ESTRUCTURA COMPLETA DEL INVOICE:');
        console.log(JSON.stringify(invoice, null, 2));
        
        // Analizar campos específicos
        console.log('\n🔍 ANÁLISIS DE CAMPOS ESPECÍFICOS:');
        
        const fieldsToCheck = [
            'proveedor', 'provider', 'supplier', 'supplier_name',
            'invoice_number', 'number', 'id',
            'amount', 'total_amount', 'amount_excluding_tax',
            'description', 'concept',
            'issue_date', 'date', 'received_date'
        ];
        
        fieldsToCheck.forEach(field => {
            if (invoice.hasOwnProperty(field)) {
                const value = invoice[field];
                const type = typeof value;
                const isArray = Array.isArray(value);
                const isObject = type === 'object' && value !== null && !isArray;
                
                console.log(`\n📄 Campo: ${field}`);
                console.log(`   📊 Tipo: ${type}${isArray ? ' (array)' : ''}${isObject ? ' (object)' : ''}`);
                console.log(`   💾 Valor:`, value);
                
                if (isObject) {
                    console.log(`   🔍 Propiedades del objeto:`);
                    Object.keys(value).forEach(key => {
                        console.log(`      - ${key}: ${typeof value[key]} = ${value[key]}`);
                    });
                }
            } else {
                console.log(`\n📄 Campo: ${field} ❌ NO EXISTE`);
            }
        });
        
        // Verificar si hay campos anidados
        console.log('\n🔍 CAMPOS ANIDADOS:');
        Object.keys(invoice).forEach(key => {
            const value = invoice[key];
            if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
                console.log(`\n📁 Objeto: ${key}`);
                Object.keys(value).forEach(subKey => {
                    console.log(`   - ${subKey}: ${typeof value[subKey]} = ${value[subKey]}`);
                });
            }
        });
        
    } catch (error) {
        console.error('❌ Error inspeccionando datos:', error.message);
        if (error.response) {
            console.error('📊 Status:', error.response.status);
            console.error('📋 Datos:', error.response.data);
        }
    }
}

// Ejecutar si se llama directamente
if (require.main === module) {
    inspectXtractData().catch(console.error);
}

module.exports = { inspectXtractData };

