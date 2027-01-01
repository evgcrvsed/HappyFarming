# Картинки: временные листы режутся один раз, при сборке образа. Дальше служба следит за папкой с листами (art/sheets, внутри контейнера /in).
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 OPENBLAS_NUM_THREADS=1
RUN pip install --no-cache-dir --root-user-action=ignore numpy==2.5.5 scipy==1.18.1 pillow==13.0.0
WORKDIR /srv/art
COPY shared/balance.json shared/doll.json shared/plants.json shared/works.json /srv/shared/
COPY art/pictures.py art/slicer.py art/atlas.py art/service.py art/clothes.py art/dress.py art/birds.py art/flock.py art/plants.py art/garden.py art/works.py art/smith.py art/hall.py art/loft.py art/wear.txt ./
COPY art/doll ./doll
COPY art/placeholders ./placeholders
RUN mkdir /none && python service.py bake /baked && python service.py once /baked /none /baked/out && rm -rf /baked/out/cells \
 && useradd -m artist && mkdir -p /in /out && chown -R artist /out
USER artist
CMD ["python", "service.py", "run", "/baked", "/in", "/out"]
