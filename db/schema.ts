import {sqliteTable,text,integer} from 'drizzle-orm/sqlite-core'
export const records=sqliteTable('records',{id:text('id').primaryKey(),body:text('body').notNull(),rev:integer('rev').notNull()})
