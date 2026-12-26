export const config = {
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306,
    // Return DATE columns as 'YYYY-MM-DD' so no time zone shifts them a day.
    dateStrings: ['DATE']
};
