const fs = require('fs');

/**
 * Script para procesar el archivo CSV de imputaciones contables
 * y generar un mapeo de CUIT a maestro e instancia
 */

function parseCSVToMapping() {
    return new Promise((resolve, reject) => {
        try {
            const mapping = {};
            const filePath = 'Brandteam - Imputaciones contables.csv';
            
            console.log('📊 Procesando archivo CSV de imputaciones contables...');
            
            // Leer el archivo completo
            const csvContent = fs.readFileSync(filePath, 'utf8');
            const lines = csvContent.split('\n');
            
            // Obtener los headers (primera línea)
            const headers = lines[0].split(',').map(h => h.trim());
            console.log('📋 Headers encontrados:', headers);
            
            // Procesar cada línea de datos
            for (let i = 1; i < lines.length; i++) {
                const line = lines[i].trim();
                if (!line) continue; // Saltar líneas vacías
                
                // Dividir por comas, pero manejar comillas
                const values = parseCSVLine(line);
                
                if (values.length >= headers.length) {
                    const row = {};
                    headers.forEach((header, index) => {
                        row[header] = values[index] ? values[index].trim() : '';
                    });
                    
                    const cuit = row['Cuit o tax id del proveedor'];
                    const maestro = row['Maestro auxiliar'];
                    const instancia = row['Instancia'];
                    const nombreProveedor = row['Nombre Proveedor'];
                    const cuentaContable = row['Cuenta contable'];
                    
                    // Solo procesar si tiene CUIT válido
                    if (cuit && cuit !== 'NULL' && cuit !== '') {
                        // Normalizar CUIT (remover guiones y espacios)
                        const normalizedCuit = cuit.replace(/[-\s]/g, '');
                        
                        mapping[normalizedCuit] = {
                            maestro: maestro || 'CCO', // Valor por defecto si está vacío
                            instancia: instancia || '3', // Valor por defecto si está vacío
                            nombreProveedor: nombreProveedor,
                            cuentaContable: cuentaContable,
                            cuitOriginal: cuit
                        };
                    }
                }
            }
            
            console.log(`✅ Procesados ${Object.keys(mapping).length} proveedores`);
            resolve(mapping);
            
        } catch (error) {
            console.error('❌ Error procesando CSV:', error);
            reject(error);
        }
    });
}

/**
 * Función para parsear una línea CSV manejando comillas
 */
function parseCSVLine(line) {
    const values = [];
    let current = '';
    let inQuotes = false;
    
    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        
        if (char === '"') {
            inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
            values.push(current);
            current = '';
        } else {
            current += char;
        }
    }
    
    values.push(current);
    return values;
}

async function generateMappingFile() {
    try {
        const mapping = await parseCSVToMapping();
        
        // Guardar el mapeo en un archivo JSON
        const mappingFile = 'mapeo_proveedores_imputaciones.json';
        fs.writeFileSync(mappingFile, JSON.stringify(mapping, null, 2));
        
        console.log(`✅ Mapeo guardado en: ${mappingFile}`);
        
        // Mostrar algunos ejemplos
        console.log('\n📋 Ejemplos del mapeo generado:');
        const examples = Object.entries(mapping).slice(0, 5);
        examples.forEach(([cuit, data]) => {
            console.log(`   CUIT: ${cuit}`);
            console.log(`     Maestro: ${data.maestro}`);
            console.log(`     Instancia: ${data.instancia}`);
            console.log(`     Proveedor: ${data.nombreProveedor}`);
            console.log(`     Cuenta: ${data.cuentaContable}`);
            console.log('');
        });
        
        // Estadísticas
        const maestros = {};
        const instancias = {};
        
        Object.values(mapping).forEach(data => {
            maestros[data.maestro] = (maestros[data.maestro] || 0) + 1;
            instancias[data.instancia] = (instancias[data.instancia] || 0) + 1;
        });
        
        console.log('📊 Estadísticas:');
        console.log('   Maestros más comunes:');
        Object.entries(maestros)
            .sort(([,a], [,b]) => b - a)
            .slice(0, 5)
            .forEach(([maestro, count]) => {
                console.log(`     ${maestro}: ${count} proveedores`);
            });
        
        console.log('   Instancias más comunes:');
        Object.entries(instancias)
            .sort(([,a], [,b]) => b - a)
            .slice(0, 5)
            .forEach(([instancia, count]) => {
                console.log(`     ${instancia}: ${count} proveedores`);
            });
        
        return mapping;
        
    } catch (error) {
        console.error('❌ Error generando mapeo:', error);
        throw error;
    }
}

// Función para buscar un proveedor por CUIT
function buscarProveedorEnMapeo(cuit, mapping) {
    if (!cuit) return null;
    
    // Normalizar CUIT
    const normalizedCuit = cuit.replace(/[-\s]/g, '');
    
    return mapping[normalizedCuit] || null;
}

// Ejecutar si es llamado directamente
if (require.main === module) {
    generateMappingFile()
        .then(() => {
            console.log('\n✅ Proceso completado exitosamente');
        })
        .catch(error => {
            console.error('❌ Error:', error);
            process.exit(1);
        });
}

module.exports = {
    parseCSVToMapping,
    generateMappingFile,
    buscarProveedorEnMapeo
};
