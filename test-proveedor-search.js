/**
 * Script de prueba para verificar la búsqueda de proveedor en IMAC
 * 
 * Ejecutar con: node test-proveedor-search.js
 */

const axios = require('axios');
const config = require('./config');

/**
 * Formatea un CUIT agregando guiones: XX-XXXXXXXX-X
 */
function formatCuitWithDashes(cuit) {
    if (!cuit || typeof cuit !== 'string') return cuit;
    const cleanCuit = cuit.replace(/-/g, '');
    if (cleanCuit.length !== 11) return cuit;
    return `${cleanCuit.slice(0, 2)}-${cleanCuit.slice(2, 10)}-${cleanCuit.slice(10)}`;
}

async function testBuscarProveedor(cuit = '20-26760542-5') {
    console.log('🧪 Prueba de búsqueda de proveedor en IMAC\n');
    console.log('='.repeat(80));
    
    // Formatear CUIT
    const formattedCuit = formatCuitWithDashes(cuit);
    console.log(`📋 CUIT a buscar: ${formattedCuit}`);
    console.log(`🔗 URL Base: ${config.targetApi.baseUrl}`);
    console.log(`🔑 Token: ${config.targetApi.token}`);
    console.log('='.repeat(80));
    
    // Construir URL
    const searchUrl = `${config.targetApi.baseUrl}/api/requests/buscar/proveedores.json?cuit=${encodeURIComponent(formattedCuit)}&token=${config.targetApi.token}`;
    console.log(`\n🌐 URL completa:`);
    console.log(searchUrl);
    console.log('');
    
    // Intentar con token en query string (método actual)
    console.log('📡 Método 1: Token en query string');
    try {
        const response1 = await axios.get(searchUrl, {
            headers: {
                'Content-Type': 'application/json'
            },
            timeout: 30000
        });
        
        console.log('✅ Éxito con token en query string');
        console.log('📊 Respuesta:', JSON.stringify(response1.data, null, 2));
        
        if (response1.data && response1.data.response && response1.data.response.length > 0) {
            const proveedor = response1.data.response[0];
            console.log(`\n✅ Proveedor encontrado:`);
            console.log(`   - ID: ${proveedor.id}`);
            console.log(`   - Nombre: ${proveedor.nombre}`);
        }
        
    } catch (error1) {
        console.log('❌ Error con token en query string');
        console.log(`   Status: ${error1.response?.status || 'N/A'}`);
        console.log(`   Message: ${error1.message}`);
        if (error1.response?.data) {
            console.log(`   Response Data:`, JSON.stringify(error1.response.data, null, 2));
        }
        
        // Intentar con token en header Authorization
        console.log('\n📡 Método 2: Token en header Authorization');
        try {
            const response2 = await axios.get(`${config.targetApi.baseUrl}/api/requests/buscar/proveedores.json?cuit=${encodeURIComponent(formattedCuit)}`, {
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${config.targetApi.token}`
                },
                timeout: 30000
            });
            
            console.log('✅ Éxito con token en header Authorization');
            console.log('📊 Respuesta:', JSON.stringify(response2.data, null, 2));
            
        } catch (error2) {
            console.log('❌ Error con token en header Authorization');
            console.log(`   Status: ${error2.response?.status || 'N/A'}`);
            console.log(`   Message: ${error2.message}`);
            if (error2.response?.data) {
                console.log(`   Response Data:`, JSON.stringify(error2.response.data, null, 2));
            }
            
            // Intentar con token en header X-API-Key
            console.log('\n📡 Método 3: Token en header X-API-Key');
            try {
                const response3 = await axios.get(`${config.targetApi.baseUrl}/api/requests/buscar/proveedores.json?cuit=${encodeURIComponent(formattedCuit)}`, {
                    headers: {
                        'Content-Type': 'application/json',
                        'X-API-Key': config.targetApi.token
                    },
                    timeout: 30000
                });
                
                console.log('✅ Éxito con token en header X-API-Key');
                console.log('📊 Respuesta:', JSON.stringify(response3.data, null, 2));
                
            } catch (error3) {
                console.log('❌ Error con token en header X-API-Key');
                console.log(`   Status: ${error3.response?.status || 'N/A'}`);
                console.log(`   Message: ${error3.message}`);
                if (error3.response?.data) {
                    console.log(`   Response Data:`, JSON.stringify(error3.response.data, null, 2));
                }
            }
        }
    }
    
    console.log('\n' + '='.repeat(80));
}

// Ejecutar si se llama directamente
if (require.main === module) {
    const cuit = process.argv[2] || '20-26760542-5';
    testBuscarProveedor(cuit)
        .then(() => {
            console.log('\n✅ Prueba completada');
            process.exit(0);
        })
        .catch((error) => {
            console.error('\n❌ Error fatal:', error);
            process.exit(1);
        });
}

module.exports = { testBuscarProveedor };








