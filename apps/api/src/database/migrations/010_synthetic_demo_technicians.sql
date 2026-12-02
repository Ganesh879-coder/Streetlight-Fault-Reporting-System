-- Migration 010: Ensure synthetic demonstration technician labels are applied on already-migrated databases
-- Safe and idempotent for both freshly migrated and previously migrated databases.

UPDATE technicians SET
  full_name = 'Ramesh Patil (Lineman Lead - Synthetic Demo)',
  email = 'ramesh.patil@demo.belagavi.local',
  assigned_zone = 'Macche & Industrial Zone (Demo Pilot)'
WHERE email = 'ramesh.patil@hescom.belagavi.in';

UPDATE technicians SET
  full_name = 'Suresh Kulkarni (Senior Wireman - Synthetic Demo)',
  email = 'suresh.kulkarni@demo.belagavi.local',
  assigned_zone = 'Tilakwadi & Camp Zone (Demo Pilot)'
WHERE email = 'suresh.kulkarni@hescom.belagavi.in';

UPDATE technicians SET
  full_name = 'Vinod Naik (Electrical Specialist - Synthetic Demo)',
  email = 'vinod.naik@demo.belagavi.local',
  assigned_zone = 'Shahapur & City Center (Demo Pilot)'
WHERE email = 'vinod.naik@hescom.belagavi.in';

UPDATE technicians SET
  full_name = 'Anand Deshpande (Maintenance Crew - Synthetic Demo)',
  email = 'anand.deshpande@demo.belagavi.local',
  assigned_zone = 'Macche West & NH4A (Demo Pilot)'
WHERE email = 'anand.deshpande@hescom.belagavi.in';
