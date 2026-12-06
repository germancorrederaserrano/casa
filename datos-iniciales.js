/* Catálogo de partida: las tareas habituales de vuestro Planning.xlsx, con su duración.
   Se carga una sola vez, al crear la casa (o desde Ajustes si el catálogo está vacío).
   Después el catálogo lo gestionáis desde la app: cada tarea nueva se guarda sola. */
window.CATALOGO_INICIAL = [
  { titulo: "Comida almuerzo",                    zona: "Cocina",             min: 60, nota: "Preparar almuerzo y lavar platos" },
  { titulo: "Comida cena",                        zona: "Cocina",             min: 60, nota: "Preparar cena y lavar platos" },
  { titulo: "Limpiar cocina",                     zona: "Cocina",             min: 20, nota: "Encimeras, puertas, armarios, fuego…" },
  { titulo: "Limpiar cafetera",                   zona: "Cocina",             min: 5,  nota: "Descalcificar / limpiar" },
  { titulo: "Limpiar el baño",                    zona: "Baño",               min: 15, nota: "Retirar toallas y productos. Spray de lejía, esperar 5 min y aclarar con trapo" },
  { titulo: "Limpiar espejos",                    zona: "Baño",               min: 15, nota: "Baño y habitaciones" },
  { titulo: "Limpiar arenero",                    zona: "Mascota/Basura",     min: 5,  nota: "" },
  { titulo: "Cambiar basura",                     zona: "Mascota/Basura",     min: 5,  nota: "Cambiar bolsa y tirarla" },
  { titulo: "Cambiar basura baño y habitaciones", zona: "Mascota/Basura",     min: 5,  nota: "Vaciar y cambiar bolsas" },
  { titulo: "Limpiar cubos de basura",            zona: "Mascota/Basura",     min: 10, nota: "Baño y cocina" },
  { titulo: "Barrer gatos",                       zona: "Mascota/Basura",     min: 5,  nota: "Barrer el estropicio de arena" },
  { titulo: "Limpiar polvo",                      zona: "Suelos/General",     min: 20, nota: "Retirar cosas de los muebles y limpiar" },
  { titulo: "Barrer y fregar suelo",              zona: "Suelos/General",     min: 20, nota: "Barrer por detrás de las puertas y fregar todo" },
  { titulo: "Cambiar sábanas",                    zona: "Suelos/General",     min: 10, nota: "Quitar, lavar y poner sábanas limpias" },
  { titulo: "Limpiar lámparas y ventiladores",    zona: "Profunda/Periódica", min: 15, nota: "Con escalera" },
  { titulo: "Limpiar frigorífico",                zona: "Profunda/Periódica", min: 20, nota: "Vaciar y limpiar por dentro" },
  { titulo: "Limpiar TV, Play y ordenador",       zona: "Profunda/Periódica", min: 10, nota: "Alcohol y gamuza" },
  { titulo: "Limpiar horno",                      zona: "Profunda/Periódica", min: 10, nota: "Limpieza interior" },
  { titulo: "Limpiar patio",                      zona: "Profunda/Periódica", min: 30, nota: "Barrer/fregar y recoger" },
  { titulo: "Limpiar ventanas",                   zona: "Profunda/Periódica", min: 20, nota: "Raíles, quitar ventanas y limpiar" },
  { titulo: "Limpiar puertas",                    zona: "Profunda/Periódica", min: 20, nota: "Hojas y marcos" },
  { titulo: "Limpiar trasteros",                  zona: "Profunda/Periódica", min: 30, nota: "Arriba baño y salón chico" },
  { titulo: "Planificar comidas / lista compra",  zona: "Gestión",            min: 20, nota: "Mirar lo que hay y hacer la lista" },
  { titulo: "Planificar semana de limpieza",      zona: "Gestión",            min: 20, nota: "Revisar y reajustar huecos" },
  { titulo: "Ir a comprar",                       zona: "Gestión",            min: 30, nota: "" },
  { titulo: "Lavadora",                           zona: "Gestión",            min: 10, nota: "Poner la lavadora y tender" },
  { titulo: "Tareas retrasadas",                  zona: "Gestión",            min: 30, nota: "Todo lo que no hayamos hecho antes" }
];
