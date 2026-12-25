# Jeu statique servi par nginx : rien à compiler. Compatible avec le constructeur Docker classique.
FROM nginx:stable-alpine-slim
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY site /usr/share/nginx/html
# La copie de travail peut venir d'un umask restrictif : nginx doit tout pouvoir lire.
RUN chmod -R a+rX /usr/share/nginx/html /etc/nginx/conf.d
EXPOSE 80
