require('dotenv').config();

module.exports = {
    // API Configuration
    sourceApi: {
        url: process.env.SOURCE_API_URL || 'https://api.xtract.app/api/v1/invoices',
        token: process.env.API_TOKEN || 'GkvnBBBrHBiTSrjJPs8eBEQcedZSugaCYI7Psddp6Oe9uDDhRbHGi6x19zluHNdR',
        pageSize: process.env.PAGE_SIZE || 20,
        maxBodyLength: process.env.MAX_BODY_LENGTH || Infinity
    },
    
    // Target API Configuration
    targetApi: {
        url: process.env.TARGET_API_URL || 'http://app.brandteam.com.ar:9190/api/requests/crear/imac-comprobantes-proveedores.json',
        token: process.env.TARGET_API_TOKEN || 'CNRVKe1UdyO98DZ38C',
        baseUrl: process.env.IMAC_BASE_URL || 'http://app.brandteam.com.ar:9190',
        csrfToken: process.env.IMAC_CSRF_TOKEN || '2l%2FSKEkeACPzOn8qb5wrXDNmNmVlYWI5ODc0OWQzODk0MzJhMWE1Y2MyYjk5ZDdjYmUzYTAwMTk%3D',
        headers: {
            'Cookie': `csrfToken=${process.env.IMAC_CSRF_TOKEN || '2l%2FSKEkeACPzOn8qb5wrXDNmNmVlYWI5ODc0OWQzODk0MzJhMWE1Y2MyYjk5ZDdjYmUzYTAwMTk%3D'}`
        }
    },
    
    // Xtract API Configuration for status updates
    xtractApi: {
        url: process.env.XTRACT_API_URL || 'https://api.xtract.app/api/v1/invoices',
        token: process.env.XTRACT_API_TOKEN || 'GkvnBBBrHBiTSrjJPs8eBEQcedZSugaCYI7Psddp6Oe9uDDhRbHGi6x19zluHNdR'
    },
    redis: {
        host: process.env.REDIS_HOST || '172.25.237.52',
        port: process.env.REDIS_PORT || 6379,
        password: process.env.REDIS_PASSWORD || null,
        db: process.env.REDIS_DB || 0
    },
    // Request Configuration
    request: {
        timeout: process.env.REQUEST_TIMEOUT || 30000,
        maxRetries: process.env.MAX_RETRIES || 3
    }
};
