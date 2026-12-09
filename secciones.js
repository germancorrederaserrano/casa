/* Secciones de la lista de la compra, en el orden en que se recorren en el súper.
   Cada producto se clasifica solo por estas palabras clave (sin tildes ni mayúsculas; vale el principio
   de la palabra: "manzana" reconoce "manzanas"). Si gana la palabra más larga, "atun fresco" va a Nevera
   y "atun" a Despensa. Lo que no reconozca va a "Otros". Puedes añadir palabras cuando quieras. */
window.SECCIONES_COMPRA = [
  { id: "fruta", nombre: "Fruta y Verdura", emoji: "🥬", palabras: [
    "fruta", "verdura", "manzana", "platano", "pera", "naranja", "mandarina", "limon", "uva", "fresa", "melon",
    "sandia", "pina", "kiwi", "aguacate", "mango", "melocoton", "cereza", "ciruela", "arandano", "frambuesa",
    "lechuga", "tomate", "cebolla", "cebolleta", "ajo", "patata", "zanahoria", "pimiento", "calabacin", "berenjena",
    "pepino", "espinaca", "brocoli", "coliflor", "judias verdes", "champinon", "seta", "puerro", "apio", "perejil",
    "cilantro", "albahaca", "ensalada", "rucula", "canonigo", "calabaza", "boniato", "jengibre", "alcachofa",
    "esparrago", "repollo", "lombarda", "remolacha", "rabano", "hierbabuena"
  ]},
  { id: "nevera", nombre: "Nevera / Frescos", emoji: "🥩", palabras: [
    "leche", "yogur", "queso", "mantequilla", "nata", "huevo", "kefir", "requeson", "mozzarella", "batido",
    "pollo", "pechuga", "muslo", "contramuslo", "alitas", "ternera", "cerdo", "carne", "filete", "lomo", "costilla",
    "chuleta", "hamburguesa", "salchicha", "picada", "pavo", "cordero", "solomillo", "secreto",
    "jamon", "chorizo", "salchichon", "fuet", "embutido", "bacon", "beicon", "panceta", "mortadela", "lacon",
    "pescado", "merluza", "salmon", "atun fresco", "bacalao", "gamba", "langostino", "calamar", "sepia",
    "mejillon", "dorada", "lubina", "boqueron", "rape", "pulpo", "surimi",
    "gazpacho", "salmorejo", "tofu", "hummus", "masa de pizza", "congelado", "helado", "pizza", "croqueta"
  ]},
  { id: "despensa", nombre: "Despensa", emoji: "🥫", palabras: [
    "pan", "baguette", "pan de molde", "pan rallado", "tostada", "biscote", "picos", "regana",
    "pasta", "macarron", "espagueti", "fideo", "tallarin", "lasana", "arroz", "lenteja", "garbanzo", "alubia",
    "legumbre", "conserva", "lata", "atun", "sardina", "aceituna", "tomate frito", "tomate triturado",
    "aceite", "vinagre", "sal", "azucar", "harina", "levadura", "cafe", "infusion", "manzanilla", "cacao", "colacao",
    "galleta", "cereales", "avena", "mermelada", "miel", "chocolate", "nocilla", "nutella", "gelatina",
    "salsa", "mayonesa", "ketchup", "mostaza", "especia", "pimienta", "oregano", "pimenton", "comino", "caldo",
    "pastilla de caldo", "frutos secos", "almendra", "nuez", "cacahuete", "patatas fritas", "snack", "palomitas",
    "magdalena", "bolleria", "bizcocho", "agua", "zumo", "zumo de", "refresco", "coca cola", "cerveza", "vino", "tonica",
    "gaseosa", "leche de coco", "tortillas de trigo", "pan de hamburguesa", "maiz"
  ]},
  { id: "limpieza", nombre: "Limpieza y Hogar", emoji: "🧹", palabras: [
    "lejia", "detergente", "suavizante", "lavavajillas", "friegasuelos", "limpiador", "limpia", "amoniaco",
    "fregona", "bayeta", "estropajo", "esponja", "papel", "papel higienico", "papel de cocina", "servilleta",
    "panuelo", "bolsas de basura", "bolsa de basura", "bolsas basura", "basura", "gel", "champu", "acondicionador",
    "jabon", "desodorante", "pasta de dientes", "dentifrico", "cepillo", "compresa", "tampon", "panal",
    "colonia", "crema", "maquinilla", "cuchilla", "algodon", "bastoncillo", "insecticida", "pilas", "bombilla",
    "film", "aluminio", "ambientador", "quitagrasas", "pastillas lavavajillas", "sal lavavajillas", "toallitas"
  ]},
  { id: "mascotas", nombre: "Mascotas", emoji: "🐱", palabras: [
    "arena", "pienso", "gato", "gata", "perro", "mascota", "comida gato", "latas gato", "latas de gato",
    "antiparasitario", "pipeta", "rascador", "premios gato", "snack gato"
  ]},
  { id: "otros", nombre: "Otros", emoji: "📦", palabras: [] }
];

/* Productos que aparecen como "Habituales" el primer día. Luego la app aprende de lo que añadís. */
window.HABITUALES_INICIALES = [
  "Leche", "Pan", "Huevos", "Pechugas de pollo", "Yogures", "Tomates", "Plátanos", "Arroz",
  "Pasta", "Café", "Arena gato", "Pienso gato", "Papel higiénico", "Detergente", "Bolsas de basura"
];
