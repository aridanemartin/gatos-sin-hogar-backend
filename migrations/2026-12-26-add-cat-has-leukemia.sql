-- The API reads and writes cat.has_leukemia (FeLV), but databases created
-- from the old init.sql do not have the column. Run once per database.
ALTER TABLE `cat`
  ADD COLUMN `has_leukemia` tinyint(1) DEFAULT NULL AFTER `spayed_neutered`;
