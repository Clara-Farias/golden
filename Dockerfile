# Site estático servido pelo nginx sem privilégios (porta 8080, usuário não-root).
FROM nginxinc/nginx-unprivileged:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY *.html /usr/share/nginx/html/
COPY css /usr/share/nginx/html/css
COPY js /usr/share/nginx/html/js
COPY identidade-visual /usr/share/nginx/html/identidade-visual

EXPOSE 8080
