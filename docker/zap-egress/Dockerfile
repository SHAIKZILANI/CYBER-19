FROM alpine:3.21

RUN apk add --no-cache iptables

COPY lock-egress.sh /usr/local/bin/lock-egress.sh
RUN chmod 0555 /usr/local/bin/lock-egress.sh

CMD ["/bin/sh", "/usr/local/bin/lock-egress.sh"]
