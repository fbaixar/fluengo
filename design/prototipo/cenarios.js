// Estados reproduzíveis para revisão visual. Cada página começa com uma sessão em memória.
function demo() {
  const params = new URLSearchParams(location.search);
  es = params.get('curso') === 'es';
  const key = params.get('demo');
  const age = ['ovo', 'filhote', 'jovem', 'adulto', 'guardiao', 'colecao'].indexOf(key);
  if (age < 1) return;
  days = age === 5 ? 30 : 1;
  xp = limits[Math.min(4, age)];
  seeds = age === 1 ? 0 : Math.floor(xp / rules.seeds.xpPerSeed);
  petName = 'Carlos';
  const n = Math.min(40, Math.floor(xp / rules.xp.lessonFirst));
  for (let j = 0; j < n; j++) done().add(j);
  if (age === 5) {
    for (let j = 0; j < 8; j++) completed[+!es].add(j);
    storyRead = true;
    catalog.forEach((o, i) => {
      if (o.price) stock[i] = 1;
    });
    Object.assign(wardrobe, { chapeu: 7, pescoco: 13, asas: 16, oculos: 8, ninho: 20 });
  }
  course = courses[+es];
  course.done = true;
}
