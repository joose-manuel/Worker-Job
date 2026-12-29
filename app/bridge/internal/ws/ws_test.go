package ws

import (
	"bufio"
	"bytes"
	"encoding/binary"
	"net"
	"testing"
)

func TestComputeAcceptKeyRFC6455Vector(t *testing.T) {
	// Vector oficial del RFC 6455 sección 1.3.
	got := ComputeAcceptKey("dGhlIHNhbXBsZSBub25jZQ==")
	want := "s3pPLMBiTxaQ9kYGzzhZRbK+xOo="
	if got != want {
		t.Fatalf("ComputeAcceptKey = %q, quiero %q", got, want)
	}
}

func TestReadWriteMaskedTextFrame(t *testing.T) {
	clientSide, serverSide := net.Pipe()
	defer clientSide.Close()
	defer serverSide.Close()

	serverConn := &Conn{netConn: serverSide, br: bufio.NewReader(serverSide)}

	msg := []byte(`{"type":"ping","hello":"nexo"}`)
	mask := [4]byte{0x12, 0x34, 0x56, 0x78}

	go func() {
		var buf bytes.Buffer
		buf.WriteByte(0x81) // FIN + Text
		buf.WriteByte(0x80 | byte(len(msg)))
		buf.Write(mask[:])
		for i, b := range msg {
			buf.WriteByte(b ^ mask[i%4])
		}
		_, _ = clientSide.Write(buf.Bytes())
	}()

	got, err := serverConn.ReadText()
	if err != nil {
		t.Fatalf("ReadText error: %v", err)
	}
	if !bytes.Equal(got, msg) {
		t.Fatalf("ReadText = %q, quiero %q", got, msg)
	}

	reply := []byte(`{"type":"pong"}`)
	done := make(chan error, 1)
	go func() {
		done <- serverConn.WriteText(reply)
	}()

	var hdr [2]byte
	if _, err := clientSide.Read(hdr[:]); err != nil {
		t.Fatalf("read hdr: %v", err)
	}
	if hdr[0] != 0x81 || int(hdr[1]) != len(reply) {
		t.Fatalf("unexpected header: %x", hdr)
	}
	out := make([]byte, len(reply))
	if _, err := clientSide.Read(out); err != nil {
		t.Fatalf("read payload: %v", err)
	}
	if err := <-done; err != nil {
		t.Fatalf("WriteText error: %v", err)
	}
	if !bytes.Equal(out, reply) {
		t.Fatalf("reply = %q, quiero %q", out, reply)
	}
}

func TestWriteExtendedLengthFrame(t *testing.T) {
	clientSide, serverSide := net.Pipe()
	defer clientSide.Close()
	defer serverSide.Close()

	serverConn := &Conn{netConn: serverSide, br: bufio.NewReader(serverSide)}
	big := bytes.Repeat([]byte("a"), 300)

	go func() {
		_ = serverConn.WriteText(big)
	}()

	var hdr [4]byte
	if _, err := clientSide.Read(hdr[:]); err != nil {
		t.Fatalf("read hdr: %v", err)
	}
	if hdr[0] != 0x81 || hdr[1] != 126 {
		t.Fatalf("unexpected extended header: %x", hdr)
	}
	gotLen := binary.BigEndian.Uint16(hdr[2:4])
	if int(gotLen) != len(big) {
		t.Fatalf("length = %d, quiero %d", gotLen, len(big))
	}
}
