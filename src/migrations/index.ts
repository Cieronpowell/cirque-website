import * as migration_20261219_222642_initial from './20261219_222642_initial';
import * as migration_20261219_230451_ticketing from './20261219_230451_ticketing';

export const migrations = [
  {
    up: migration_20261219_222642_initial.up,
    down: migration_20261219_222642_initial.down,
    name: '20261219_222642_initial',
  },
  {
    up: migration_20261219_230451_ticketing.up,
    down: migration_20261219_230451_ticketing.down,
    name: '20261219_230451_ticketing'
  },
];
