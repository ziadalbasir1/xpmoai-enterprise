'use strict'

function required(name) {
  const value = process.env[name]
  if (!value || !value.trim()) {
    throw new Error(`Missing required bridge database configuration: ${name}`)
  }
  return value.trim()
}

function envBoolean(name, fallback) {
  const value = process.env[name]
  if (value === undefined || value === '') return fallback
  if (/^(1|true|yes)$/i.test(value)) return true
  if (/^(0|false|no)$/i.test(value)) return false
  throw new Error(`Invalid boolean bridge configuration: ${name}`)
}

function getP6DatabaseConfig(options = {}) {
  const schema = (process.env.P6_DB_SCHEMA || 'dbo').trim()
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(schema)) {
    throw new Error('P6_DB_SCHEMA must be a valid SQL identifier')
  }

  const requiredValue = options.allowIncomplete
    ? name => (process.env[name] || '').trim() || undefined
    : required

  return {
    schema,
    config: {
      server: requiredValue('P6_DB_SERVER'),
      database: requiredValue('P6_DB_DATABASE'),
      user: requiredValue('P6_DB_USER'),
      password: requiredValue('P6_DB_PASSWORD'),
      connectionTimeout: 30000,
      requestTimeout: 300000,
      options: {
        trustServerCertificate: envBoolean('P6_DB_TRUST_CERTIFICATE', true),
        enableArithAbort: true,
        encrypt: envBoolean('P6_DB_ENCRYPT', false),
      },
      pool: { max: 5, min: 0, idleTimeoutMillis: 30000 },
    },
  }
}

module.exports = { getP6DatabaseConfig }
