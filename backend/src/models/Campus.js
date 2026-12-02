import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

const id = () => ({ type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true });
const ref = (allowNull = false) => ({ type: DataTypes.BIGINT.UNSIGNED, allowNull });
// Las coordenadas se devuelven como número (MySQL las entrega como texto).
const coordenada = (campo, allowNull = true) => ({
  type: DataTypes.DECIMAL(campo === 'latitude' ? 9 : 10, 6), allowNull,
  get() { const valor = this.getDataValue(campo); return valor == null ? null : Number(valor); },
});
const foto = { photoStoredName: { type: DataTypes.STRING(64), allowNull: true }, photoFileName: { type: DataTypes.STRING(255), allowNull: true } };

// Sede física de una institución (Parte E).
export const Campus = sequelize.define('Campus', {
  id: id(), institutionId: ref(),
  name: { type: DataTypes.STRING(120), allowNull: false },
  address: { type: DataTypes.STRING(300), allowNull: false },
  latitude: coordenada('latitude', false), longitude: coordenada('longitude', false),
  openingHours: { type: DataTypes.STRING(300), allowNull: true },
  phone: { type: DataTypes.STRING(40), allowNull: true },
  accessNotes: { type: DataTypes.TEXT, allowNull: true },
  directions: { type: DataTypes.TEXT, allowNull: true },
  ...foto,
}, { tableName: 'campuses', underscored: true });

export const CampusBuilding = sequelize.define('CampusBuilding', {
  id: id(), campusId: ref(),
  name: { type: DataTypes.STRING(120), allowNull: false },
  latitude: coordenada('latitude'), longitude: coordenada('longitude'),
  directions: { type: DataTypes.TEXT, allowNull: true },
  hasRamp: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  hasElevator: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  hasAccessibleRestroom: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  ...foto,
}, { tableName: 'campus_buildings', underscored: true });

export const Classroom = sequelize.define('Classroom', {
  id: id(), campusId: ref(), buildingId: ref(true),
  name: { type: DataTypes.STRING(120), allowNull: false },
  floor: { type: DataTypes.STRING(30), allowNull: true },
  capacity: { type: DataTypes.INTEGER, allowNull: true },
  directions: { type: DataTypes.TEXT, allowNull: true },
}, { tableName: 'classrooms', underscored: true });
