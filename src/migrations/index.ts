import * as migration_20261219_221401_initial from './20261219_221401_initial';

export const migrations = [
  {
    up: migration_20261219_221401_initial.up,
    down: migration_20261219_221401_initial.down,
    name: '20261219_221401_initial'
  },
];
