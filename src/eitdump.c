/*
 * eitdump.c
 *
 * Dump DVB PSI/SI sections from a PID.
 *
 * Example:
 *   eitdump -a 0 -d 0 -p 0x12 -N 1000 > epg.eit
 *
 * Compile:
 *   gcc -O2 -Wall eitdump.c -o eitdump
 */

#include <errno.h>
#include <fcntl.h>
#include <getopt.h>
#include <linux/dvb/dmx.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <unistd.h>

#define BUF_SIZE 4096

static void usage(const char *prog)
{
    fprintf(stderr,
        "Usage: %s [-a adapter] [-d demux] [-p pid] [-N sections]\n",
        prog);
    exit(1);
}

int main(int argc, char **argv)
{
    int adapter = 0;
    int demux = 0;
    uint16_t pid = 0x12;
    long max_sections = -1;

    int c;

    while ((c = getopt(argc, argv, "a:d:p:N:")) != -1)
    {
        switch (c)
        {
        case 'a':
            adapter = atoi(optarg);
            break;

        case 'd':
            demux = atoi(optarg);
            break;

        case 'p':
            pid = (uint16_t)strtol(optarg, NULL, 0);
            break;

        case 'N':
            max_sections = strtol(optarg, NULL, 0);
            break;

        default:
            usage(argv[0]);
        }
    }

    char devname[128];

    snprintf(devname, sizeof(devname),
             "/dev/dvb/adapter%d/demux%d",
             adapter, demux);

    int fd = open(devname, O_RDONLY);

    if (fd < 0)
    {
        perror(devname);
        return 1;
    }

    struct dmx_sct_filter_params flt;

    memset(&flt, 0, sizeof(flt));

    flt.pid = pid;

    /* no filtering -> accept all table IDs on this PID */
    memset(flt.filter.filter, 0x00, DMX_FILTER_SIZE);
    memset(flt.filter.mask,   0x00, DMX_FILTER_SIZE);
    memset(flt.filter.mode,   0x00, DMX_FILTER_SIZE);

    flt.timeout = 0;
    flt.flags = DMX_IMMEDIATE_START;

    if (ioctl(fd, DMX_SET_FILTER, &flt) < 0)
    {
        perror("DMX_SET_FILTER");
        close(fd);
        return 1;
    }

    uint8_t buf[BUF_SIZE];
    long sections = 0;

    while (max_sections < 0 || sections < max_sections)
    {
        ssize_t n = read(fd, buf, sizeof(buf));

        if (n < 0)
        {
            if (errno == EINTR)
                continue;

            perror("read");
            break;
        }

        if (n == 0)
            break;

        if (write(STDOUT_FILENO, buf, n) != n)
        {
            perror("write");
            break;
        }

        ++sections;
    }

    close(fd);
    return 0;
}
