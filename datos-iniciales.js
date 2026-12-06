/* Tareas de partida, sacadas de vuestro Planning.xlsx (hoja "2_Catalogo_Tareas").
   Solo se cargan una vez, al crear la casa (o desde Ajustes si la lista está vacía).
   Frecuencias válidas: diaria, cada2, semanal, quincenal, mensual, puntual */
window.TAREAS_INICIALES = [
  { titulo: "Comida almuerzo",              zona: "Cocina",     frecuencia: "diaria",    nota: "Preparar almuerzo y lavar platos" },
  { titulo: "Comida cena",                  zona: "Cocina",     frecuencia: "diaria",    nota: "Preparar cena y lavar platos" },
  { titulo: "Limpiar arenero",              zona: "Mascotas",   frecuencia: "diaria",    nota: "" },
  { titulo: "Lavadora",                     zona: "General",    frecuencia: "cada2",     nota: "Poner la lavadora y tender" },
  { titulo: "Cambiar basura",               zona: "Cocina",     frecuencia: "cada2",     nota: "Cambiar bolsa y tirarla" },
  { titulo: "Limpiar el baño",              zona: "Baño",       frecuencia: "semanal",   nota: "Retirar toallas y productos. Spray lejía (esperar 5 min) y aclarar con trapo" },
  { titulo: "Cambiar basura baño y habitaciones", zona: "Baño", frecuencia: "semanal",   nota: "Vaciar y cambiar bolsas" },
  { titulo: "Limpiar cocina",               zona: "Cocina",     frecuencia: "semanal",   nota: "Encimeras, puertas, armarios, fuego…" },
  { titulo: "Limpiar polvo",                zona: "Salón",      frecuencia: "semanal",   nota: "Retirar cosas de los muebles y limpiar" },
  { titulo: "Barrer y fregar suelo",        zona: "General",    frecuencia: "semanal",   nota: "Barrer por detrás de las puertas y fregar todo" },
  { titulo: "Cambiar sábanas",              zona: "Dormitorio", frecuencia: "semanal",   nota: "Quitar, lavar y poner sábanas limpias" },
  { titulo: "Limpiar cubos de basura",      zona: "General",    frecuencia: "semanal",   nota: "Baño y cocina" },
  { titulo: "Barrer gatos",                 zona: "Mascotas",   frecuencia: "semanal",   nota: "Barrer el estropicio de arena" },
  { titulo: "Planificar comidas / lista compra", zona: "General", frecuencia: "semanal", nota: "Mirar lo que hay y hacer lista" },
  { titulo: "Ir a comprar",                 zona: "General",    frecuencia: "semanal",   nota: "" },
  { titulo: "Planificar semana de limpieza",zona: "General",    frecuencia: "semanal",   nota: "Revisar y reajustar huecos" },
  { titulo: "Limpiar espejos",              zona: "Baño",       frecuencia: "quincenal", nota: "Baño y habitaciones" },
  { titulo: "Limpiar cafetera",             zona: "Cocina",     frecuencia: "quincenal", nota: "Descalcificar / limpiar" },
  { titulo: "Limpiar TV, Play y ordenador", zona: "Salón",      frecuencia: "quincenal", nota: "Alcohol y gamuza" },
  { titulo: "Limpiar patio",                zona: "Exterior",   frecuencia: "quincenal", nota: "Barrer/fregar y recoger" },
  { titulo: "Limpiar frigorífico",          zona: "Cocina",     frecuencia: "mensual",   nota: "Vaciar y limpiar por dentro" },
  { titulo: "Limpiar horno",                zona: "Cocina",     frecuencia: "mensual",   nota: "Limpieza interior" },
  { titulo: "Limpiar ventanas",             zona: "General",    frecuencia: "mensual",   nota: "Raíles, quitar ventanas y limpiar" },
  { titulo: "Limpiar puertas",              zona: "General",    frecuencia: "mensual",   nota: "Hojas y marcos" },
  { titulo: "Limpiar lámparas y ventiladores", zona: "General", frecuencia: "mensual",   nota: "Con escalera" },
  { titulo: "Limpiar trasteros",            zona: "General",    frecuencia: "mensual",   nota: "Arriba baño y salón chico" }
];
